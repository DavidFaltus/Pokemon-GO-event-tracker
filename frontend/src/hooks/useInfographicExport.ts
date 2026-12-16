import { useEffect, useRef, useState, RefObject } from 'react';
import {
  getFontEmbedCSS,
  disableTextClipping,
  resolveFontScriptProfile,
  getExportFontFamilyStack,
} from '../utils/exportPoster';
import { fetchImageAsBase64 } from '../utils/imageResolver';
import { trackExportPoster } from '../utils/analytics';
import type { Language } from '../data/translations';

export interface ExportAsPngOptions {
  lang?: Language;
  /** When exporting multiple slides sequentially, keep isExporting managed by caller or allow chained calls */
  skipSuccessToast?: boolean;
}

export interface UseInfographicExportResult {
  /** Ref to attach to the poster container div */
  posterRef: RefObject<HTMLDivElement | null>;
  /** Whether export is currently in progress */
  isExporting: boolean;
  /** Whether the last export succeeded (resets after 3s) */
  exportSuccess: boolean;
  /** Call this to trigger the PNG export + download */
  exportAsPng: (filename: string, options?: ExportAsPngOptions) => Promise<void>;
}

export function useInfographicExport(): UseInfographicExportResult {
  const posterRef = useRef<HTMLDivElement>(null);
  const isExportingRef = useRef(false);
  const successTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportSuccess, setExportSuccess] = useState(false);

  useEffect(() => {
    return () => {
      if (successTimeoutRef.current !== null) {
        clearTimeout(successTimeoutRef.current);
        successTimeoutRef.current = null;
      }
    };
  }, []);

  const exportAsPng = async (filename: string, options?: ExportAsPngOptions) => {
    if (!posterRef.current || isExportingRef.current) return;
    isExportingRef.current = true;
    setIsExporting(true);
    await new Promise((r) => setTimeout(r, 120));
    if (!posterRef.current) {
      isExportingRef.current = false;
      setIsExporting(false);
      return;
    }

    const posterNode = posterRef.current;
    posterNode.classList.add('is-exporting');

    const originalSrcs: { img: HTMLImageElement; origSrc: string }[] = [];
    let restoreClipping: (() => void) | null = null;

    try {
      const imgs = Array.from(posterNode.querySelectorAll('img'));

      await Promise.all(
        imgs.map(async (img) => {
          const origSrc = img.src;
          if (origSrc && !origSrc.startsWith('data:')) {
            originalSrcs.push({ img, origSrc });
            try {
              const base64 = await fetchImageAsBase64(origSrc, img);
              if (base64 && base64.startsWith('data:')) {
                img.src = base64;
              } else {
                img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
              }
            } catch {
              img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
            }
          }
        })
      );

      if (typeof document !== 'undefined' && (document as any).fonts) {
        await (document as any).fonts.ready;
      }
      if (!posterRef.current) return;

      restoreClipping = disableTextClipping(posterNode);
      const textSample = posterNode.textContent || '';
      const fontProfile = resolveFontScriptProfile(options?.lang, textSample);
      const fontEmbedCSS = await getFontEmbedCSS({ lang: options?.lang, textSample });

      const rect = posterNode.getBoundingClientRect();
      const w = Math.round(rect.width) || posterNode.offsetWidth || 480;
      const h = Math.round(w * 1.25);

      const { toPng } = await import('html-to-image');
      const dataUrl = await toPng(posterNode, {
        cacheBust: false,
        skipFonts: !fontEmbedCSS,
        fontEmbedCSS: fontEmbedCSS || undefined,
        width: w,
        height: h,
        canvasWidth: 1080,
        canvasHeight: 1350,
        pixelRatio: 1080 / w,
        backgroundColor: '#0d1117',
        filter: (domNode) => {
          if (domNode instanceof HTMLElement) {
            if (
              domNode.classList.contains('edit-toolbar') ||
              domNode.classList.contains('editable-image-overlay') ||
              domNode.classList.contains('editable-text-icon') ||
              domNode.classList.contains('image-edit-overlay') ||
              domNode.classList.contains('editable-image-badge') ||
              domNode.classList.contains('pokemon-picker-modal')
            ) {
              return false;
            }
          }
          return true;
        },
        style: {
          width: `${w}px`,
          height: `${h}px`,
          maxWidth: `${w}px`,
          minWidth: `${w}px`,
          fontFamily: getExportFontFamilyStack(fontProfile),
          margin: '0',
          transform: 'none',
        },
      });

      const finalFilename = filename.endsWith('.png') ? filename : `${filename}.png`;
      const link = document.createElement('a');
      link.download = finalFilename;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      trackExportPoster({ fileName: finalFilename, lang: options?.lang });
      setTimeout(() => {
        if (link.parentNode) {
          link.parentNode.removeChild(link);
        }
      }, 500);

      if (!options?.skipSuccessToast) {
        setExportSuccess(true);
        if (successTimeoutRef.current !== null) {
          clearTimeout(successTimeoutRef.current);
        }
        successTimeoutRef.current = setTimeout(() => {
          successTimeoutRef.current = null;
          setExportSuccess(false);
        }, 3000);
      }
    } catch (err) {
      console.error('Export failed', err);
    } finally {
      posterNode.classList.remove('is-exporting');
      originalSrcs.forEach(({ img, origSrc }) => {
        img.src = origSrc;
      });
      if (restoreClipping) {
        restoreClipping();
      }
      isExportingRef.current = false;
      setIsExporting(false);
    }
  };

  return { posterRef, isExporting, exportSuccess, exportAsPng };
}
