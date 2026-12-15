import type { ReactNode } from 'react';
import { InfoTip } from './InfoTip';
import { Card as JlCard } from './ui/card';

export function Card({
  title,
  step,
  info,
  children,
  aside,
}: {
  title: string;
  step?: number;
  info?: ReactNode;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section aria-label={title}>
      <JlCard>
        <JlCard.Header
          className="items-center! max-sm:px-4!"
          title={
            <span className="flex items-center gap-2">
              {step !== undefined && (
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs text-white">{step}</span>
              )}
              <h2>{title}</h2>
              {info && <InfoTip label={title}>{info}</InfoTip>}
            </span>
          }
          action={aside}
        />
        <JlCard.Body className="max-sm:p-4!">{children}</JlCard.Body>
      </JlCard>
    </section>
  );
}
