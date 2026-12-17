import React, { useState } from 'react';
import type { CustomPromptInput, GamePrompt, ScaleFormat } from '@shared/types';

interface CustomPromptsModalProps {
  open: boolean;
  customPrompts: GamePrompt[];
  onAdd: (prompt: CustomPromptInput) => void;
  onRemove: (promptId: string) => void;
  onClose: () => void;
}

export const CustomPromptsModal: React.FC<CustomPromptsModalProps> = ({
  open,
  customPrompts,
  onAdd,
  onRemove,
  onClose,
}) => {
  const [kind, setKind] = useState<'SLIDER' | 'CHOICE'>('SLIDER');
  const [text, setText] = useState('');
  const [format, setFormat] = useState<ScaleFormat>('PERCENT');
  const [lowLabel, setLowLabel] = useState('');
  const [highLabel, setHighLabel] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');

  if (!open) return null;

  const canSubmit =
    text.trim().length >= 6 &&
    (kind === 'SLIDER' || [optA, optB, optC, optD].every((o) => o.trim().length > 0));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    if (kind === 'SLIDER') {
      onAdd({
        kind: 'SLIDER',
        text: text.trim(),
        format,
        lowLabel: lowLabel.trim() || undefined,
        highLabel: highLabel.trim() || undefined,
      });
    } else {
      onAdd({
        kind: 'CHOICE',
        text: text.trim(),
        options: [optA.trim(), optB.trim(), optC.trim(), optD.trim()],
      });
    }
    setText('');
    setLowLabel('');
    setHighLabel('');
    setOptA('');
    setOptB('');
    setOptC('');
    setOptD('');
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="cp-title" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="cp-title">Custom Room Prompts</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Done
          </button>
        </div>

        <div className="modal-body">
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.94rem' }}>
            Add inside-joke questions for your group! Custom Sliders play first in Rounds 2 &amp; 4;
            Custom 4-Choice prompts play first in Round 3 (Underdog Hijack).
          </p>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="custom-kind-tabs">
              <button
                type="button"
                className={`btn btn-sm ${kind === 'SLIDER' ? 'btn-cobalt' : 'btn-secondary'}`}
                onClick={() => setKind('SLIDER')}
              >
                0–100 Slider Prompt
              </button>
              <button
                type="button"
                className={`btn btn-sm ${kind === 'CHOICE' ? 'btn-amber' : 'btn-secondary'}`}
                onClick={() => setKind('CHOICE')}
              >
                4-Choice Underdog Prompt
              </button>
            </div>

            <div>
              <label className="field-label" htmlFor="cp-question">
                Question
              </label>
              <input
                id="cp-question"
                className="text-input"
                type="text"
                maxLength={180}
                placeholder={
                  kind === 'SLIDER'
                    ? 'e.g. How much would you pay to never attend another 8am meeting?'
                    : 'e.g. Best local spot for post-game tacos?'
                }
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </div>

            {kind === 'SLIDER' ? (
              <>
                <div>
                  <label className="field-label" htmlFor="cp-format">
                    Scale Format
                  </label>
                  <select
                    id="cp-format"
                    className="text-input"
                    value={format}
                    onChange={(e) => setFormat(e.target.value as ScaleFormat)}
                  >
                    <option value="PERCENT">Percentage (0% – 100%)</option>
                    <option value="CURRENCY">Dollars ($0 – $100)</option>
                    <option value="RATING">Rating (0 – 100)</option>
                  </select>
                </div>
                <div className="form-grid-2">
                  <div>
                    <label className="field-label" htmlFor="cp-low">
                      0-End Label (Optional)
                    </label>
                    <input
                      id="cp-low"
                      className="text-input"
                      type="text"
                      maxLength={28}
                      placeholder="e.g. Never"
                      value={lowLabel}
                      onChange={(e) => setLowLabel(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="field-label" htmlFor="cp-high">
                      100-End Label (Optional)
                    </label>
                    <input
                      id="cp-high"
                      className="text-input"
                      type="text"
                      maxLength={28}
                      placeholder="e.g. Instant Yes"
                      value={highLabel}
                      onChange={(e) => setHighLabel(e.target.value)}
                    />
                  </div>
                </div>
              </>
            ) : (
              <div className="form-grid-2">
                <input
                  className="text-input"
                  type="text"
                  maxLength={60}
                  placeholder="Choice A"
                  value={optA}
                  onChange={(e) => setOptA(e.target.value)}
                />
                <input
                  className="text-input"
                  type="text"
                  maxLength={60}
                  placeholder="Choice B"
                  value={optB}
                  onChange={(e) => setOptB(e.target.value)}
                />
                <input
                  className="text-input"
                  type="text"
                  maxLength={60}
                  placeholder="Choice C"
                  value={optC}
                  onChange={(e) => setOptC(e.target.value)}
                />
                <input
                  className="text-input"
                  type="text"
                  maxLength={60}
                  placeholder="Choice D"
                  value={optD}
                  onChange={(e) => setOptD(e.target.value)}
                />
              </div>
            )}

            <div>
              <button type="submit" className="btn btn-primary" disabled={!canSubmit}>
                Add Custom Prompt
              </button>
            </div>
          </form>

          {customPrompts.length > 0 && (
            <div className="rules-section">
              <h3>Queued Custom Prompts ({customPrompts.length})</h3>
              <div className="custom-prompt-list">
                {customPrompts.map((cp) => (
                  <div key={cp.id} className="custom-prompt-item">
                    <div>
                      <span
                        className="mono"
                        style={{ fontSize: '0.75rem', color: 'var(--brass-500)', marginRight: 8 }}
                      >
                        [{cp.kind}]
                      </span>
                      <span>{cp.text}</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => onRemove(cp.id)}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
