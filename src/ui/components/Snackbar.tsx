import { useEffect, useState } from 'react';
import { formatAlertMessage } from '../labels';

interface SnackbarProps {
  message: string | null;
  /** Any value whose identity changes on each new snapshot so repeated identical messages re-trigger. */
  trigger: unknown;
}

const SNACKBAR_MS = 4000;

export function Snackbar({ message, trigger }: SnackbarProps) {
  const [visibleText, setVisibleText] = useState<string | null>(null);

  useEffect(() => {
    if (!message) {
      setVisibleText(null);
      return;
    }
    setVisibleText(formatAlertMessage(message));
    const timer = window.setTimeout(() => {
      setVisibleText(null);
    }, SNACKBAR_MS);
    return () => window.clearTimeout(timer);
  }, [message, trigger]);

  if (!visibleText) return null;

  return (
    <div className="snackbar" role="alert" aria-live="assertive">
      <span className="snackbar-text">{visibleText}</span>
      <button
        type="button"
        className="btn-sm btn-ghost snackbar-close"
        aria-label="Dismiss notification"
        onClick={() => setVisibleText(null)}
      >
        ×
      </button>
    </div>
  );
}
