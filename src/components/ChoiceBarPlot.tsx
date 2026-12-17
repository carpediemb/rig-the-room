import React from 'react';
import type { AnonymousGuessItem, ChoicePrompt, RevealDot } from '@shared/types';

interface ChoiceBarPlotProps {
  prompt: ChoicePrompt;
  mode: 'ANONYMOUS' | 'REVEAL';
  anonymousGuesses?: AnonymousGuessItem[];
  revealDots?: RevealDot[];
  showTruth?: boolean;
  winningOptionIds?: string[];
  tally?: Record<string, number>;
  showTarget?: boolean;
  targetOptionId?: string;
  poppedQualifyingIds?: Set<string>;
}

const LETTERS = ['A', 'B', 'C', 'D'];

export const ChoiceBarPlot: React.FC<ChoiceBarPlotProps> = ({
  prompt,
  mode,
  anonymousGuesses = [],
  revealDots = [],
  showTruth = false,
  winningOptionIds = [],
  tally = {},
  showTarget = false,
  targetOptionId,
  poppedQualifyingIds,
}) => {
  return (
    <div className="choice-plot-grid">
      {prompt.options.map((opt, idx) => {
        const isWinner = showTruth && winningOptionIds.includes(opt.id);
        const isTarget = showTarget && targetOptionId === opt.id;

        const anonDots =
          mode === 'ANONYMOUS'
            ? anonymousGuesses.filter((g) => String(g.value) === opt.id)
            : [];

        const revDots =
          mode === 'REVEAL' ? revealDots.filter((d) => String(d.value) === opt.id) : [];

        return (
          <div
            key={opt.id}
            className={`choice-plot-card ${isTarget ? 'target' : isWinner ? 'winner' : ''}`}
          >
            <div className="choice-plot-top">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span className="tv-choice-letter">{LETTERS[idx]}</span>
                <span className="choice-plot-label">{opt.label}</span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                {isWinner && <span className="choice-tag winner">STEP 1 #1 ({tally[opt.id] ?? 0})</span>}
                {isTarget && <span className="choice-tag target">RIGGER TARGET</span>}
              </div>
            </div>

            <div className="choice-dots-row">
              {mode === 'ANONYMOUS'
                ? anonDots.map((d, dIdx) => (
                    <div
                      key={d.dotId}
                      className="nl-dot"
                      style={{ animationDelay: `${Math.min(600, dIdx * 45)}ms` }}
                    />
                  ))
                : revDots.map((d) => {
                    const isPopped =
                      d.isQualifying && (!poppedQualifyingIds || poppedQualifyingIds.has(d.playerId));
                    return (
                      <div
                        key={d.playerId}
                        title={d.displayName}
                        className={`nl-dot ${
                          d.role === 'RIGGER' && showTarget
                            ? 'cover'
                            : isPopped
                              ? 'qualifying'
                              : showTarget
                                ? 'muted'
                                : ''
                        }`}
                      />
                    );
                  })}
              {mode === 'ANONYMOUS' && anonDots.length === 0 && (
                <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>No guesses</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
