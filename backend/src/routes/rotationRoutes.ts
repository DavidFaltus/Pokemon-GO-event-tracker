import express from 'express';
import {
  getEggsRotation,
  getMonthlySchedule,
  getRaidsRotation,
  getResearchRotation,
  getRocketRotation,
  listRotationReports,
  reviewRotationReport,
  saveEggsRotation,
  saveMonthlySchedule,
  saveRaidsRotation,
  saveResearchRotation,
  saveRocketRotation,
  submitRotationReport,
  validateRotationReportPayload
} from '../services/rotationManagerService';
import { parseMonthlyScheduleText } from '../ingest/scheduleExpander';
import { RotationCategory, RotationReportStatus } from '../types';

export type RateLimiterFactory = (
  windowMs: number,
  maxRequests: number,
  scope?: string
) => express.RequestHandler;

function safeRotationError(err: unknown, fallback: string): string {
  console.error('[RotationRoutes]', err);
  if (process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE)) {
    return fallback;
  }
  return err instanceof Error && err.message ? err.message : fallback;
}

export interface RotationRouterDeps {
  requireAuth: express.RequestHandler;
  rateLimit: RateLimiterFactory;
  onRotationChanged?: (category: RotationCategory | 'monthly-schedule') => void;
}

/**
 * Rotation Manager Admin CRUD & Phase 5 Crowdsourcing Router.
 * Mounted at `/api` in `index.ts`.
 */
export function createRotationRouter(deps: RotationRouterDeps): express.Router {
  const router = express.Router();
  const { requireAuth, rateLimit, onRotationChanged } = deps;

  // ==========================================================================
  // Admin Rotation CRUD (protected by requireAuth)
  // ==========================================================================

  // 1. Raids Rotation
  router.get('/admin/rotations/raids', requireAuth, async (_req, res) => {
    try {
      const raids = await getRaidsRotation();
      res.json({ success: true, total: raids.length, raids });
    } catch (err: any) {
      res.status(500).json({ error: safeRotationError(err, 'Failed to load raids rotation') });
    }
  });

  router.put('/admin/rotations/raids', requireAuth, async (req, res) => {
    try {
      const payload = Array.isArray(req.body) ? req.body : req.body?.raids;
      if (!Array.isArray(payload)) {
        return res.status(400).json({ error: 'Expected raids array in request body.' });
      }
      const raids = await saveRaidsRotation(payload);
      onRotationChanged?.('raids');
      res.json({ success: true, total: raids.length, raids });
    } catch (err: any) {
      res.status(500).json({ error: safeRotationError(err, 'Failed to save raids rotation') });
    }
  });

  // 2. Team GO Rocket Rotation
  router.get('/admin/rotations/rocket', requireAuth, async (_req, res) => {
    try {
      const rocket = await getRocketRotation();
      res.json({ success: true, rocket });
    } catch (err: any) {
      res.status(500).json({ error: safeRotationError(err, 'Failed to load rocket rotation') });
    }
  });

  router.put('/admin/rotations/rocket', requireAuth, async (req, res) => {
    try {
      const payload = req.body?.rocket || req.body;
      if (!payload || (typeof payload !== 'object' && !Array.isArray(payload))) {
        return res.status(400).json({ error: 'Expected rocket lineup payload.' });
      }
      const rocket = await saveRocketRotation(payload);
      onRotationChanged?.('rocket');
      res.json({ success: true, rocket });
    } catch (err: any) {
      res.status(500).json({ error: safeRotationError(err, 'Failed to save rocket rotation') });
    }
  });

  // 3. Egg Pools Rotation
  router.get('/admin/rotations/eggs', requireAuth, async (_req, res) => {
    try {
      const eggs = await getEggsRotation();
      res.json({ success: true, total: eggs.length, eggs });
    } catch (err: any) {
      res.status(500).json({ error: safeRotationError(err, 'Failed to load eggs rotation') });
    }
  });

  router.put('/admin/rotations/eggs', requireAuth, async (req, res) => {
    try {
      const payload = Array.isArray(req.body) ? req.body : req.body?.eggs;
      if (!Array.isArray(payload)) {
        return res.status(400).json({ error: 'Expected eggs array in request body.' });
      }
      const eggs = await saveEggsRotation(payload);
      onRotationChanged?.('eggs');
      res.json({ success: true, total: eggs.length, eggs });
    } catch (err: any) {
      res.status(500).json({ error: safeRotationError(err, 'Failed to save eggs rotation') });
    }
  });

  // 4. Field Research Rotation
  router.get('/admin/rotations/research', requireAuth, async (_req, res) => {
    try {
      const research = await getResearchRotation();
      res.json({ success: true, total: research.length, research });
    } catch (err: any) {
      res.status(500).json({ error: safeRotationError(err, 'Failed to load research rotation') });
    }
  });

  router.put('/admin/rotations/research', requireAuth, async (req, res) => {
    try {
      const payload = Array.isArray(req.body) ? req.body : req.body?.research;
      if (!Array.isArray(payload)) {
        return res.status(400).json({ error: 'Expected research array in request body.' });
      }
      const research = await saveResearchRotation(payload);
      onRotationChanged?.('research');
      res.json({ success: true, total: research.length, research });
    } catch (err: any) {
      res.status(500).json({ error: safeRotationError(err, 'Failed to save research rotation') });
    }
  });

  // 5. Monthly Recurring Schedule (Spotlight Hours, Raid Hours, Max Mondays, Raid Rotations)
  router.get('/admin/rotations/monthly-schedule', requireAuth, async (_req, res) => {
    try {
      const schedule = await getMonthlySchedule();
      res.json({ success: true, schedule });
    } catch (err: any) {
      res.status(500).json({ error: safeRotationError(err, 'Failed to load monthly schedule') });
    }
  });

  router.put('/admin/rotations/monthly-schedule', requireAuth, async (req, res) => {
    try {
      const payload = req.body?.schedule ?? req.body;
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        return res.status(400).json({ error: 'Expected monthly schedule object in request body.' });
      }
      const hasAnySection =
        Array.isArray(payload.spotlightHours) ||
        Array.isArray(payload.raidHours) ||
        Array.isArray(payload.maxMondays) ||
        Array.isArray(payload.raidRotations);
      if (!hasAnySection) {
        return res.status(400).json({
          error:
            'Schedule payload must contain at least one array: spotlightHours, raidHours, maxMondays, or raidRotations.'
        });
      }

      const { schedule, synthesizedEvents } = await saveMonthlySchedule(payload);
      onRotationChanged?.('monthly-schedule');
      res.json({
        success: true,
        schedule,
        synthesizedCount: synthesizedEvents.length
      });
    } catch (err: any) {
      res.status(500).json({ error: safeRotationError(err, 'Failed to save monthly schedule') });
    }
  });

  router.post('/admin/rotations/monthly-schedule/parse', requireAuth, async (req, res) => {
    try {
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!text) {
        return res.status(400).json({ error: 'Expected non-empty text field in request body.' });
      }
      const schedule = await parseMonthlyScheduleText(text);
      res.json({ success: true, schedule });
    } catch (err: any) {
      res.status(500).json({ error: safeRotationError(err, 'Failed to parse monthly schedule text') });
    }
  });

  // ==========================================================================
  // Phase 5: Crowdsourced Rotation Reporting (Public submit + Admin review)
  // ==========================================================================

  // Public submission — strict rate limit: 10 requests / 15 minutes per IP
  router.post('/rotations/report', rateLimit(15 * 60 * 1000, 10, 'rotations:report'), async (req, res) => {
    try {
      const validation = validateRotationReportPayload(req.body);
      if (!validation.valid) {
        return res.status(400).json({ success: false, error: validation.error });
      }
      const report = await submitRotationReport(validation.data);
      return res.status(201).json({ success: true, report });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: safeRotationError(err, 'Failed to submit rotation report.')
      });
    }
  });

  // Admin: List reports (optional ?status=pending|approved|rejected)
  router.get('/admin/rotations/reports', requireAuth, async (req, res) => {
    try {
      const rawStatus = String(req.query.status || '').trim().toLowerCase();
      const statusFilter: RotationReportStatus | undefined =
        rawStatus === 'pending' || rawStatus === 'approved' || rawStatus === 'rejected'
          ? rawStatus
          : undefined;
      const reports = await listRotationReports(statusFilter);
      res.json({ success: true, total: reports.length, reports });
    } catch (err: any) {
      res.status(500).json({ error: safeRotationError(err, 'Failed to load rotation reports.') });
    }
  });

  // Admin: Approve report
  router.post('/admin/rotations/reports/:id/approve', requireAuth, async (req, res) => {
    try {
      const reviewNote = typeof req.body?.reviewNote === 'string' ? req.body.reviewNote : undefined;
      const updated = await reviewRotationReport(req.params.id, 'approved', reviewNote);
      if (!updated) {
        return res.status(404).json({ error: 'Rotation report not found.' });
      }
      res.json({ success: true, report: updated });
    } catch (err: any) {
      res.status(500).json({ error: safeRotationError(err, 'Failed to approve rotation report.') });
    }
  });

  // Admin: Reject report
  router.post('/admin/rotations/reports/:id/reject', requireAuth, async (req, res) => {
    try {
      const reviewNote = typeof req.body?.reviewNote === 'string' ? req.body.reviewNote : undefined;
      const updated = await reviewRotationReport(req.params.id, 'rejected', reviewNote);
      if (!updated) {
        return res.status(404).json({ error: 'Rotation report not found.' });
      }
      res.json({ success: true, report: updated });
    } catch (err: any) {
      res.status(500).json({ error: safeRotationError(err, 'Failed to reject rotation report.') });
    }
  });

  return router;
}
