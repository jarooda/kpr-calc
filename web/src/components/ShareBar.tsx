import { useEffect, useRef } from 'react';
import { toHash } from '../persist';
import { initialState, type AppState } from '../state';
import { Button } from './ui/button';
import { toast, type ToastOptions } from './ui/toast';

export function ShareBar({ state, onLoad }: { state: AppState; onLoad: (s: AppState) => void }) {
  const last = useRef<{ id: number; undo: boolean }>(undefined);

  // One message at a time: a new one replaces the old one and gets its full display time.
  const show = (options: ToastOptions, undo = false) => {
    if (last.current) toast.dismiss(last.current.id);
    last.current = { id: toast(options), undo };
  };

  // Undo is only offered until the next edit, so it never discards newer work.
  useEffect(() => {
    if (last.current?.undo && state !== initialState) {
      toast.dismiss(last.current.id);
      last.current = undefined;
    }
  }, [state]);

  const copy = async () => {
    const link = window.location.href.split('#')[0] + toHash(state);
    try {
      await navigator.clipboard.writeText(link);
      show({
        tone: 'success',
        title: 'Tautan disalin',
        description: 'Siapa pun yang punya tautan ini bisa melihat angka simulasi Anda.',
      });
    } catch {
      show({
        tone: 'warning',
        title: 'Salin tautan ini secara manual',
        description: (
          <input
            readOnly
            aria-label="Tautan simulasi"
            value={link}
            onFocus={(e) => e.target.select()}
            className="mt-1 w-full rounded border border-line px-2 py-1"
          />
        ),
        duration: Infinity,
      });
    }
  };

  const reset = () => {
    show(
      {
        tone: 'info',
        title: 'Kembali ke contoh awal',
        action: { label: 'Urungkan', onClick: () => onLoad(state) },
        duration: Infinity,
      },
      true,
    );
    onLoad(initialState);
  };

  return (
    <div className="flex gap-2">
      <Button type="button" size="sm" onClick={copy}>
        Salin tautan
      </Button>
      <Button type="button" variant="secondary" size="sm" onClick={reset}>
        Reset
      </Button>
    </div>
  );
}
