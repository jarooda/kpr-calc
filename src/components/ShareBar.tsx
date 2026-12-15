import { useState } from 'react';
import { toHash } from '../persist';
import { initialState, type AppState } from '../state';
import { Button } from './ui/button';

type Notice = { text: string; link?: string; undo?: AppState };

export function ShareBar({ state, onLoad }: { state: AppState; onLoad: (s: AppState) => void }) {
  const [notice, setNotice] = useState<Notice | null>(null);

  // Undo is only offered until the next edit, so it never discards newer work.
  const visible = notice && (!notice.undo || state === initialState) ? notice : null;

  const copy = async () => {
    const link = window.location.href.split('#')[0] + toHash(state);
    try {
      await navigator.clipboard.writeText(link);
      setNotice({ text: 'Tautan disalin. Siapa pun yang punya tautan ini bisa melihat angka simulasi Anda.' });
    } catch {
      setNotice({ text: 'Salin tautan ini secara manual:', link });
    }
  };

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <div className="flex gap-2">
        <Button type="button" size="sm" onClick={copy}>
          Salin tautan
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => {
            setNotice({ text: 'Kembali ke contoh awal.', undo: state });
            onLoad(initialState);
          }}
        >
          Reset
        </Button>
      </div>
      <div role="status" className="max-w-sm text-xs text-muted sm:text-right">
        {visible && (
          <>
            {visible.text}{' '}
            {visible.link && (
              <input
                readOnly
                aria-label="Tautan simulasi"
                value={visible.link}
                onFocus={(e) => e.target.select()}
                className="mt-1 w-full rounded border border-line px-2 py-1"
              />
            )}
            {visible.undo && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  onLoad(visible.undo!);
                  setNotice(null);
                }}
              >
                Urungkan
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
