import crypto from 'crypto';
import express from 'express';
import {
  ALL_WAVE1_CHANNELS,
  SocialChannelKey,
  SocialSummaryKind,
  SocialWave,
} from '../types/social';
import {
  attachRenderedMediaToJob,
  clearSocialQueue,
  deleteSocialJob,
  getPendingRenderJobs,
  getSocialAutomationStatus,
  parseSummaryReferenceDate,
  planPeriodicSummaryJobs,
  planSocialJobsForEvents,
  processDueSocialJobs,
  publishSingleJobNow,
  rerenderSocialJob,
  retrySocialJob,
  SocialJobActionError,
  triggerGitHubRenderWorkflow,
  updateSocialAutomationConfig,
  updateSocialJob,
  uploadAndAttachWorkerBinary,
  uploadCustomMediaToSocialJob,
} from '../services/socialQueueService';
import {
  buildOAuthStartUrl,
  completeOAuthCallback,
  exchangeAndStoreMetaToken,
} from '../services/socialTokenStore';
import type { SocialEventDetailsInput, SocialEventInput } from '../services/socialCopyService';

function timingSafeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function safeSocialError(err: unknown, fallback: string): string {
  console.error('[SocialRoutes]', err);
  if (process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE)) {
    return fallback;
  }
  return err instanceof Error && err.message ? err.message : fallback;
}

export interface SocialRouterDeps {
  requireAuth: express.RequestHandler;
  isAdminRequest: (req: express.Request) => boolean;
  getEventsAndDetails: () => Promise<{
    events: SocialEventInput[];
    detailsMap: Record<string, SocialEventDetailsInput>;
  }>;
}

export function createSocialRouter(deps: SocialRouterDeps): express.Router {
  const router = express.Router();
  const { requireAuth, isAdminRequest, getEventsAndDetails } = deps;

  const requireAdminOrWorker: express.RequestHandler = (req, res, next) => {
    if (isAdminRequest(req)) return next();

    const workerSecret = (process.env.SOCIAL_WORKER_SECRET || process.env.CRON_SECRET || '').trim();
    if (workerSecret) {
      const provided = String(
        req.headers['x-social-worker-secret'] || req.headers['x-cron-secret'] || ''
      ).trim();
      if (provided && timingSafeEqual(provided, workerSecret)) {
        return next();
      }
    }
    return res.status(401).json({ error: 'Unauthorized social worker/admin request' });
  };

  // GET /api/admin/social/status
  router.get('/status', requireAuth, async (_req, res) => {
    try {
      const status = await getSocialAutomationStatus();
      res.json({ success: true, ...status });
    } catch (err) {
      res.status(500).json({ error: safeSocialError(err, 'Failed to load social automation status') });
    }
  });

  // PUT /api/admin/social/config
  router.put('/config', requireAuth, async (req, res) => {
    try {
      const config = await updateSocialAutomationConfig(req.body || {});
      res.json({ success: true, config });
    } catch (err) {
      res.status(500).json({ error: safeSocialError(err, 'Failed to update social config') });
    }
  });

  // POST /api/admin/social/plan — trigger Wave 1/Wave 2 scan immediately
  router.post('/plan', requireAuth, async (req, res) => {
    try {
      const { events, detailsMap } = await getEventsAndDetails();
      const newEventIDs = Array.isArray(req.body?.newEventIDs)
        ? req.body.newEventIDs.map(String)
        : [];
      const result = await planSocialJobsForEvents(events, detailsMap, newEventIDs);
      res.json({
        success: true,
        enqueuedCount: result.enqueued.length,
        skippedCount: result.skipped.length,
        dispatchedRender: result.dispatchedRender,
        enqueued: result.enqueued,
        skipped: result.skipped.slice(0, 20),
      });
    } catch (err) {
      res.status(500).json({ error: safeSocialError(err, 'Failed to plan social jobs') });
    }
  });

  // POST /api/admin/social/enqueue — manually enqueue a specific event across chosen channels
  router.post('/enqueue', requireAuth, async (req, res) => {
    try {
      const eventID = String(req.body?.eventID || '').trim();
      if (!eventID) {
        return res.status(400).json({ error: 'Missing eventID' });
      }
      const { events, detailsMap } = await getEventsAndDetails();
      const target = events.find((e) => e.eventID === eventID);
      if (!target) {
        return res.status(404).json({ error: `Event "${eventID}" not found` });
      }

      const rawChannels = Array.isArray(req.body?.channels) ? req.body.channels : ALL_WAVE1_CHANNELS;
      const validChannels = rawChannels.filter((c: any): c is SocialChannelKey =>
        ALL_WAVE1_CHANNELS.includes(c)
      );
      const wave: SocialWave =
        req.body?.wave === 'breaking' ||
        req.body?.wave === 'weekly_summary' ||
        req.body?.wave === 'monthly_summary'
          ? req.body.wave
          : 'pre_event';

      const result = await planSocialJobsForEvents([target], detailsMap, [], {
        channelsOverride: validChannels.length > 0 ? validChannels : ALL_WAVE1_CHANNELS,
        waveOverride: wave,
        bypassQualityGate: Boolean(req.body?.bypassQualityGate),
      });
      res.json({
        success: true,
        enqueuedCount: result.enqueued.length,
        enqueued: result.enqueued,
        skipped: result.skipped,
        dispatchedRender: result.dispatchedRender,
      });
    } catch (err) {
      res.status(500).json({ error: safeSocialError(err, 'Failed to enqueue social job') });
    }
  });

  // POST /api/admin/social/enqueue-summary — manually enqueue a weekly or monthly summary
  router.post('/enqueue-summary', requireAuth, async (req, res) => {
    try {
      const rawKind = String(req.body?.kind || '').trim().toLowerCase();
      if (rawKind !== 'weekly' && rawKind !== 'monthly') {
        return res.status(400).json({ error: 'Invalid kind; expected "weekly" or "monthly"' });
      }
      const kind: SocialSummaryKind = rawKind;

      const rawRefDate =
        req.body?.referenceDate !== undefined && req.body?.referenceDate !== null
          ? String(req.body.referenceDate).trim()
          : undefined;
      if (rawRefDate && parseSummaryReferenceDate(rawRefDate) === null) {
        return res
          .status(400)
          .json({ error: 'Invalid referenceDate; expected YYYY-MM-DD (or YYYY-MM for monthly)' });
      }

      const rawChannels = Array.isArray(req.body?.channels) ? req.body.channels : undefined;
      const validChannels = rawChannels
        ? rawChannels.filter((c: any): c is SocialChannelKey => ALL_WAVE1_CHANNELS.includes(c))
        : undefined;

      const { events, detailsMap } = await getEventsAndDetails();
      const result = await planPeriodicSummaryJobs(events, detailsMap, {
        kind,
        referenceDate: rawRefDate || undefined,
        channelsOverride: validChannels && validChannels.length > 0 ? validChannels : undefined,
        manual: true,
      });

      return res.json({
        success: true,
        kind,
        periodKey: result.periodKey,
        referenceDate: result.referenceDate,
        enqueuedCount: result.enqueued.length,
        enqueued: result.enqueued,
        skipped: result.skipped,
        dispatchedRender: result.dispatchedRender,
      });
    } catch (err) {
      return res
        .status(500)
        .json({ error: safeSocialError(err, 'Failed to enqueue periodic summary') });
    }
  });

  // POST /api/admin/social/process — process due jobs immediately
  router.post('/process', requireAuth, async (_req, res) => {
    try {
      const result = await processDueSocialJobs();
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(500).json({ error: safeSocialError(err, 'Failed to process due social jobs') });
    }
  });

  // POST /api/admin/social/dispatch-render — trigger GitHub Actions render workflow manually
  router.post('/dispatch-render', requireAuth, async (_req, res) => {
    try {
      const pending = await getPendingRenderJobs();
      const dispatched = await triggerGitHubRenderWorkflow(pending.map((j) => j.id));
      res.json({
        success: true,
        pendingCount: pending.length,
        dispatched,
      });
    } catch (err) {
      res.status(500).json({ error: safeSocialError(err, 'Failed to dispatch render workflow') });
    }
  });

  // GET /api/admin/social/pending-renders — polled by GitHub Actions / local render worker
  router.get('/pending-renders', requireAdminOrWorker, async (_req, res) => {
    try {
      const jobs = await getPendingRenderJobs();
      res.json({ success: true, count: jobs.length, jobs });
    } catch (err) {
      res.status(500).json({ error: safeSocialError(err, 'Failed to load pending render jobs') });
    }
  });

  // POST /api/admin/social/jobs/:id/media — attach externally hosted HTTPS media URLs
  router.post('/jobs/:id/media', requireAdminOrWorker, async (req, res) => {
    try {
      const job = await attachRenderedMediaToJob(req.params.id, {
        mediaUrls: Array.isArray(req.body?.mediaUrls) ? req.body.mediaUrls : undefined,
        videoUrl: typeof req.body?.videoUrl === 'string' ? req.body.videoUrl : undefined,
        markReady: req.body?.markReady,
      });
      if (!job) return res.status(404).json({ error: 'Social job not found' });
      res.json({ success: true, job });
    } catch (err) {
      res.status(500).json({ error: safeSocialError(err, 'Failed to attach media to job') });
    }
  });

  // POST /api/admin/social/jobs/:id/upload-binary — worker uploads PNG/MP4 directly to public GCS
  router.post(
    '/jobs/:id/upload-binary',
    requireAdminOrWorker,
    express.raw({
      type: ['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'application/octet-stream'],
      limit: '25mb',
    }),
    async (req, res) => {
      try {
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          return res.status(400).json({ error: 'Empty binary upload body' });
        }
        const contentType = String(req.headers['content-type'] || 'application/octet-stream')
          .split(';')[0]
          .trim();
        const filename = String(req.query.filename || `asset-${Date.now()}.bin`);
        const markReady = req.query.markReady !== 'false';
        const result = await uploadAndAttachWorkerBinary(
          req.params.id,
          req.body,
          contentType,
          filename,
          { markReady }
        );
        if (!result.job || !result.publicUrl) {
          return res
            .status(503)
            .json({ error: 'Upload failed (ensure GCS is enabled and job ID exists)' });
        }
        res.json({ success: true, publicUrl: result.publicUrl, job: result.job });
      } catch (err) {
        res.status(500).json({ error: safeSocialError(err, 'Binary upload failed') });
      }
    }
  );

  // POST /api/admin/social/jobs/:id/publish-now
  router.post('/jobs/:id/publish-now', requireAuth, async (req, res) => {
    try {
      const forceDryRun = Boolean(req.body?.forceDryRun);
      const result = await publishSingleJobNow(req.params.id, { forceDryRun });
      if (!result.job) return res.status(404).json({ error: 'Social job not found' });
      if (!result.published) {
        return res.status(400).json({ success: false, error: result.error, job: result.job });
      }
      res.json({ success: true, job: result.job });
    } catch (err) {
      res.status(500).json({ error: safeSocialError(err, 'Failed to publish social job') });
    }
  });

  // PATCH /api/admin/social/jobs/:id — edit caption/hashtags/schedule/videoScenes (and optionally re-render)
  router.patch('/jobs/:id', requireAuth, async (req, res) => {
    try {
      const result = await updateSocialJob(req.params.id, req.body || {});
      return res.json({
        success: true,
        job: result.job,
        dispatchedRender: result.dispatchedRender,
      });
    } catch (err) {
      if (err instanceof SocialJobActionError) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      return res.status(500).json({ error: safeSocialError(err, 'Failed to update social job') });
    }
  });

  // POST /api/admin/social/jobs/:id/rerender — reset rendered media & dispatch fresh render
  router.post('/jobs/:id/rerender', requireAuth, async (req, res) => {
    try {
      const dispatch =
        typeof req.body?.dispatch === 'boolean' ? req.body.dispatch : undefined;
      const result = await rerenderSocialJob(req.params.id, { dispatch });
      return res.json({
        success: true,
        job: result.job,
        dispatchedRender: result.dispatchedRender,
      });
    } catch (err) {
      if (err instanceof SocialJobActionError) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      return res.status(500).json({ error: safeSocialError(err, 'Failed to re-render social job') });
    }
  });

  // POST /api/admin/social/jobs/:id/upload-media — admin uploads custom PNG/JPEG/WEBP slide(s) or MP4 video
  router.post(
    '/jobs/:id/upload-media',
    requireAuth,
    express.json({ limit: '35mb' }),
    async (req, res) => {
      try {
        const result = await uploadCustomMediaToSocialJob(req.params.id, {
          files: req.body?.files,
          replace: req.body?.replace,
        });
        return res.json({
          success: true,
          job: result.job,
          uploadedUrls: result.uploadedUrls,
        });
      } catch (err) {
        if (err instanceof SocialJobActionError) {
          return res.status(err.statusCode).json({ error: err.message });
        }
        return res.status(500).json({ error: safeSocialError(err, 'Failed to upload custom media') });
      }
    }
  );

  // POST /api/admin/social/jobs/:id/retry
  router.post('/jobs/:id/retry', requireAuth, async (req, res) => {
    try {
      const job = await retrySocialJob(req.params.id);
      if (!job) return res.status(404).json({ error: 'Social job not found' });
      res.json({ success: true, job });
    } catch (err) {
      res.status(500).json({ error: safeSocialError(err, 'Failed to retry social job') });
    }
  });

  // GET /api/admin/social/oauth/:channel/start — returns official OAuth authorize URL for 1-click connect
  router.get('/oauth/:channel/start', requireAuth, (req, res) => {
    const channel = String(req.params.channel || '') as SocialChannelKey;
    if (!ALL_WAVE1_CHANNELS.includes(channel)) {
      return res.status(400).json({ error: 'Invalid social channel' });
    }
    const baseUrl =
      (process.env.SOCIAL_BACKEND_URL || '').trim() ||
      `${req.protocol}://${req.get('host')}`;
    const result = buildOAuthStartUrl(channel, baseUrl);
    if ('error' in result) {
      return res.status(400).json({ error: result.error });
    }
    return res.json({ success: true, ...result });
  });

  // GET /api/admin/social/oauth/:channel/callback — official OAuth callback (state-protected)
  router.get('/oauth/:channel/callback', async (req, res) => {
    const channel = String(req.params.channel || '') as SocialChannelKey;
    if (!ALL_WAVE1_CHANNELS.includes(channel)) {
      return res.status(400).send('Invalid social channel');
    }
    const code = String(req.query.code || '').trim();
    const state = String(req.query.state || '').trim();
    const errParam = String(req.query.error_description || req.query.error || '').trim();

    if (errParam || !code || !state) {
      return res
        .status(400)
        .send(`<h2>OAuth Failed</h2><p>${errParam || 'Missing authorization code or state.'}</p>`);
    }

    const baseUrl =
      (process.env.SOCIAL_BACKEND_URL || '').trim() ||
      `${req.protocol}://${req.get('host')}`;
    const result = await completeOAuthCallback(channel, code, state, baseUrl);
    if (!result.success) {
      return res
        .status(400)
        .send(`<h2>Connection Failed (${channel})</h2><p>${result.error || 'Unknown error'}</p>`);
    }

    return res.send(
      `<!doctype html><html><body style="font-family:sans-serif;background:#0b0e18;color:#f8fafc;padding:40px;text-align:center">` +
        `<h2 style="color:#4ade80">✅ Connected ${channel}${result.username ? ` (@${result.username})` : ''}!</h2>` +
        `<p>Token stored securely with automatic refresh enabled. You can close this window and refresh /admin.</p>` +
        `</body></html>`
    );
  });

  // POST /api/admin/social/tokens/instagram — paste Meta short-lived/system token -> exchange 60d + discover IG ID
  router.post('/tokens/instagram', requireAuth, async (req, res) => {
    try {
      const rawToken = String(req.body?.accessToken || '').trim();
      if (!rawToken) return res.status(400).json({ error: 'Missing accessToken' });
      const result = await exchangeAndStoreMetaToken(rawToken);
      if (!result.success) return res.status(400).json({ error: result.error });
      return res.json(result);
    } catch (err) {
      return res.status(500).json({ error: safeSocialError(err, 'Failed to store Meta token') });
    }
  });

  // DELETE /api/admin/social/queue — bulk clear non-published (or all) jobs
  router.delete('/queue', requireAuth, async (req, res) => {
    try {
      const includePublished = req.query.includePublished === 'true';
      const eventID = typeof req.query.eventID === 'string' ? req.query.eventID.trim() : undefined;
      const result = await clearSocialQueue({ includePublished, eventID });
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(500).json({ error: safeSocialError(err, 'Failed to clear social queue') });
    }
  });

  // DELETE /api/admin/social/jobs/:id
  router.delete('/jobs/:id', requireAuth, async (req, res) => {
    try {
      const deleted = await deleteSocialJob(req.params.id);
      if (!deleted) return res.status(404).json({ error: 'Social job not found' });
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: safeSocialError(err, 'Failed to delete social job') });
    }
  });

  return router;
}
