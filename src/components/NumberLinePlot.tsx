import React, { useMemo } from 'react';
import { formatScaleValue } from '@shared/prompts';
import type {
  AnonymousGuessItem,
  MissionDirection,
  RevealDot,
  SliderPrompt,
} from '@shared/types';

interface NumberLinePlotProps {
  prompt: SliderPrompt;
  mode: 'ANONYMOUS' | 'REVEAL';
  anonymousGuesses?: AnonymousGuessItem[];
  revealDots?: RevealDot[];
  showFrozenMean?: boolean;
  frozenMean?: number;
  showThreshold?: boolean;
  direction?: MissionDirection;
  threshold?: number;
  /** Number of qualifying guesses currently popped during Beat 4+ countdown */
  poppedQualifyingIds?: Set<string>;
  unmaskRiggerCovers?: boolean;
}

interface BucketItem {
  id: string;
  variant: 'anon' | 'qualifying' | 'cover' | 'crowd-nonqual';
  delayMs: number;
  title?: string;
}

export const NumberLinePlot: React.FC<NumberLinePlotProps> = ({
  prompt,
  mode,
  anonymousGuesses = [],
  revealDots = [],
  showFrozenMean = false,
  frozenMean,
  showThreshold = false,
  direction,
  threshold,
  poppedQualifyingIds,
  unmaskRiggerCovers = false,
}) => {
  const span = Math.max(1, prompt.max - prompt.min);
  const toPercent = (val: number) => Math.max(0, Math.min(100, ((val - prompt.min) / span) * 100));

  // Group into 2-unit visual bins so overlapping guesses stack cleanly with numeric badges on dense stacks
  const stacks = useMemo(() => {
    const map = new Map<number, BucketItem[]>();

    if (mode === 'ANONYMOUS') {
      anonymousGuesses.forEach((g, idx) => {
        const num = Number(g.value);
        if (!Number.isFinite(num)) return;
        const bin = Math.round(num / 2) * 2;
        const list = map.get(bin) ?? [];
        list.push({
          id: g.dotId,
          variant: 'anon',
          delayMs: Math.min(720, idx * 42),
          title: g.valueFormatted,
        });
        map.set(bin, list);
      });
    } else {
      revealDots.forEach((d, idx) => {
        const num = Number(d.value);
        if (!Number.isFinite(num)) return;
        const bin = Math.round(num / 2) * 2;
        const list = map.get(bin) ?? [];

        let variant: BucketItem['variant'] = 'crowd-nonqual';
        if (d.role === 'RIGGER' && unmaskRiggerCovers) {
          variant = 'cover';
        } else if (d.isQualifying && (!poppedQualifyingIds || poppedQualifyingIds.has(d.playerId))) {
          variant = 'qualifying';
        } else if (d.role === 'RIGGER') {
          variant = 'anon';
        }

        list.push({
          id: d.playerId,
          variant,
          delayMs: Math.min(350, idx * 20),
          title: `${d.displayName}: ${d.valueFormatted}`,
        });
        map.set(bin, list);
      });
    }

    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [mode, anonymousGuesses, revealDots, unmaskRiggerCovers, poppedQualifyingIds]);

  const ticks = [0, 25, 50, 75, 100].map((pct) => {
    const val = prompt.min + (span * pct) / 100;
    return formatScaleValue(val, prompt.format);
  });

  const thresholdPct = threshold !== undefined ? toPercent(threshold) : 0;

  return (
    <div className="number-line-wrap">
      <div className="number-line-canvas">
        {showThreshold && threshold !== undefined && direction && (
          <div
            className={`nl-threshold-zone ${direction === 'HIGH' ? 'high' : 'low'}`}
            style={
              direction === 'HIGH'
                ? { left: `${thresholdPct}%`, right: 0 }
                : { left: 0, width: `${thresholdPct}%` }
            }
          >
            <div
              className="nl-threshold-label"
              style={direction === 'HIGH' ? { left: 10 } : { right: 10 }}
            >
              TARGET: {formatScaleValue(threshold, prompt.format)}{' '}
              {direction === 'HIGH' ? 'OR MORE' : 'OR LESS'}
            </div>
          </div>
        )}

        {showFrozenMean && frozenMean !== undefined && (
          <div className="nl-mean-line" style={{ left: `${toPercent(frozenMean)}%` }}>
            <div className="nl-mean-tag">
              ROOM AVG: {formatScaleValue(frozenMean, prompt.format)}
            </div>
          </div>
        )}

        {stacks.map(([bin, items]) => {
          const maxVisible = 5;
          const visibleItems = items.slice(0, maxVisible);
          const overflow = items.length - maxVisible;

          return (
            <div
              key={bin}
              className="nl-stack"
              style={{ left: `${toPercent(bin)}%` }}
            >
              {visibleItems.map((item) => (
                <div
                  key={item.id}
                  title={item.title}
                  className={`nl-dot ${
                    item.variant === 'qualifying'
                      ? 'qualifying'
                      : item.variant === 'cover'
                        ? 'cover'
                        : item.variant === 'crowd-nonqual' && showThreshold
                          ? 'muted'
                          : ''
                  }`}
                  style={{ animationDelay: `${item.delayMs}ms` }}
                />
              ))}
              {items.length >= 4 && (
                <div className="nl-stack-badge">
                  {overflow > 0 ? `+${overflow} (${items.length})` : `×${items.length}`}
                </div>
              )}
            </div>
          );
        })}

        <div className="nl-baseline" />
      </div>

      <div className="nl-ticks">
        {ticks.map((label, i) => (
          <span key={i}>{label}</span>
        ))}
      </div>
    </div>
  );
};
