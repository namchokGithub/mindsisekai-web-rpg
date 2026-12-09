import { useEffect, useState } from 'react';
import { RULES } from '../../core/content';

/**
 * Display-only clock: milliseconds since `source` (a committed state object) last changed.
 * Lets timers and bars move smoothly between 1s TICK commits without touching state or logs.
 * Capped at 1.5 ticks so the display never runs far ahead of committed state (e.g. a stalled tab).
 */
const MAX_LEAD_MS = RULES.checkpointCadenceMs * 1.5;
const REDUCED_MOTION_STEP_MS = 250;

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

export function useSinceCommit(source: unknown, active: boolean): number {
  const [anchor, setAnchor] = useState(() => ({ source, at: nowMs() }));
  const [now, setNow] = useState(anchor.at);

  // A new committed value resets the display clock (adjust-state-during-render pattern).
  if (anchor.source !== source) {
    const at = nowMs();
    setAnchor({ source, at });
    setNow(at);
  }

  useEffect(() => {
    if (!active || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      return;
    }
    const step = prefersReducedMotion() ? REDUCED_MOTION_STEP_MS : 0;
    let last = 0;
    let frame = window.requestAnimationFrame(function loop(t) {
      if (t - last >= step) {
        last = t;
        setNow(nowMs());
      }
      frame = window.requestAnimationFrame(loop);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [active, anchor]);

  if (!active) return 0;
  return Math.min(MAX_LEAD_MS, Math.max(0, now - anchor.at));
}
