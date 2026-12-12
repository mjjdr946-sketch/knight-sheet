'use client';

/**
 * v29 fix devops : toast à AUTO-DISMISS (4 s) — les toasts v29 ne se
 * refermaient jamais tout seuls (il fallait les toucher). Le clic reste
 * possible pour un renvoi immédiat. Zéro alert().
 */
import { useEffect } from 'react';

const DELAI_AUTO = 4000;

export default function Toast({ message, onClear }: { message: string; onClear: () => void }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onClear, DELAI_AUTO);
    return () => clearTimeout(timer);
  }, [message, onClear]);

  if (!message) return null;
  return (
    <button
      type="button"
      onClick={onClear}
      role="status"
      className="fixed inset-x-4 bottom-24 z-50 rounded-lg border border-zinc-700 bg-zinc-950/95 px-3 py-2.5 text-left text-xs text-zinc-200 shadow-xl lg:bottom-6"
    >
      {message}
    </button>
  );
}
