import { useEffect, useId, useState, useSyncExternalStore, type ReactNode } from 'react';
import { InfoIcon } from './icons';
import { Button } from './ui/button';
import { Popover } from './ui/popover';
import { Tooltip } from './ui/tooltip';

// Same query JLDS uses to switch its Tooltip off.
const noHover = () => window.matchMedia('(hover: none)');
const subscribe = (onChange: () => void) => {
  const query = noHover();
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

/**
 * "i" button that explains the label next to it: a tooltip on hover or keyboard focus,
 * or a popover on tap where there is no hover (JLDS hides tooltips there).
 * Put it beside a <label>, not inside, or tapping it would also focus the field.
 */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  const isTouch = useSyncExternalStore(subscribe, () => noHover().matches);
  const id = useId();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open || isTouch) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, isTouch]);

  const name = `Penjelasan: ${label}`;

  if (isTouch) {
    return (
      <Popover
        trigger={
          <button type="button" className="info-tip" aria-label={name}>
            <InfoIcon />
          </button>
        }
      >
        {({ close }) => (
          <div className="space-y-2 text-left text-base font-normal whitespace-normal text-ink">
            <div className="font-semibold">{label}</div>
            <div className="text-muted">{children}</div>
            <Button type="button" variant="secondary" fullWidth onClick={close}>
              Tutup
            </Button>
          </div>
        )}
      </Popover>
    );
  }

  return (
    <Tooltip
      open={open}
      onOpenChange={setOpen}
      content={
        <span id={id} className="info-tip__text">
          {children}
        </span>
      }
    >
      <button type="button" className="info-tip" aria-label={name} aria-describedby={id} onClick={() => setOpen(true)}>
        <InfoIcon />
      </button>
    </Tooltip>
  );
}

/** Label text with its InfoTip. */
export const WithInfo = ({ label, info, children }: { label: string; info: ReactNode; children?: ReactNode }) => (
  <span className="inline-flex items-center gap-1">
    {children ?? label}
    <InfoTip label={label}>{info}</InfoTip>
  </span>
);
