import React, { useEffect } from 'react';

interface HowToPlayModalProps {
  open: boolean;
  onClose: () => void;
}

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({ open, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="htp-title" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="htp-title">How to Play Rig the Room</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close rules">
            Close
          </button>
        </div>

        <div className="modal-body">
          <div className="rules-section">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <h3>Watch the 55-Second Tutorial</h3>
              <a
                href="/videos/how-to-play.mp4"
                download="rig-the-room-how-to-play.mp4"
                className="btn btn-ghost btn-sm"
                style={{ textDecoration: 'none' }}
              >
                Download MP4
              </a>
            </div>
            <div className="tutorial-video-frame">
              <video
                src="/videos/how-to-play.mp4"
                controls
                playsInline
                preload="metadata"
              />
            </div>
          </div>

          <div className="rules-section">
            <h3>The Premise</h3>
            <p>
              Every round, everyone secretly answers an opinion question for themselves—and the room’s
              honest average is <strong>frozen in secret</strong>. Then secret roles are dealt. Everyone
              debates out loud, bluffing is encouraged, and the Crowd tries to guess the frozen room
              average while a few secret <strong>Riggers</strong> try to pull guesses past a hidden target!
            </p>
          </div>

          <div className="rules-section">
            <h3>The Two Sides</h3>
            <div className="rules-role-grid">
              <div className="rules-role-card crowd">
                <strong>The Crowd (Most Players)</strong>
                <p>
                  Figure out what the room <em>actually</em> averaged in Step 1, ignore the loud bluffers,
                  and accuse a Rigger during the vote.
                </p>
              </div>
              <div className="rules-role-card rigger">
                <strong>The Riggers (1–4 Secret Players)</strong>
                <p>
                  You see your partners and a secret Target Threshold (for example, <em>$65 or more</em>).
                  Convince enough Crowd players to guess past your target—without getting caught!
                </p>
              </div>
            </div>
          </div>

          <div className="rules-section">
            <h3>Every Round in 5 Fast Steps</h3>
            <div className="rules-steps-list">
              <div className="rules-step-item">
                <strong>1. Be Honest (Blue Screen · 15s)</strong>
                <span>
                  Answer strictly for <em>yourself</em> before roles even exist. Your honest answer helps
                  set the frozen room truth.
                </span>
              </div>
              <div className="rules-step-item">
                <strong>2. Secret Role Peek (8s)</strong>
                <span>
                  Hold or tap to privately check your role. Both roles look identical from across the room
                  so nobody can peek at your screen color.
                </span>
              </div>
              <div className="rules-step-item">
                <strong>3. Talk &amp; Bluff Out Loud (35–40s)</strong>
                <span>
                  Debate what the room averaged! Lying about what you answered is completely legal.
                  Riggers subtly steer the room toward their target.
                </span>
              </div>
              <div className="rules-step-item">
                <strong>4. Guess the Room (Amber Screen · 12s)</strong>
                <span>
                  Lock in your guess of the frozen Step 1 average. Riggers enter a harmless cover guess so
                  they blend in on TV.
                </span>
              </div>
              <div className="rules-step-item">
                <strong>5. Accuse a Suspect (25s)</strong>
                <span>
                  All guesses drop onto the TV anonymously. Tap the player you think was rigging the room,
                  then watch the 6-beat reveal!
                </span>
              </div>
            </div>
          </div>

          <div className="rules-example-box">
            <strong>Quick Example:</strong> The question asks how much you’d pay to skip a 6 a.m. hike.
            Everyone answers honestly and the room secretly averages <strong>$50</strong>. Mike &amp; Sarah
            are dealt Rigger cards: <em>“Get 3 Crowd players to guess $65 or more.”</em> During debate, Mike
            swears he put $90 (even though he really put $5!). If 3 Crowd players guess $65+, Mike &amp; Sarah
            win the Heist—even if Mike gets busted!
          </div>

          <div className="rules-section">
            <h3>How Points Work (5 Rounds · Round 5 is 2×!)</h3>
            <table className="rules-scoring-table">
              <thead>
                <tr>
                  <th>Role</th>
                  <th>How You Score</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>Crowd</strong></td>
                  <td>
                    <strong>Accuracy:</strong> Up to <strong>+250</strong> (minus 10 pts per unit away from
                    the frozen mean; +250 for exact #1 on 4-choice rounds).<br />
                    <strong>Detective:</strong> <strong>+150</strong> for accusing <em>any</em> Rigger.<br />
                    <strong>Held the Line:</strong> <strong>+50</strong> if the Riggers fail their heist.
                  </td>
                </tr>
                <tr>
                  <td><strong>Rigger</strong></td>
                  <td>
                    <strong>Heist:</strong> <strong>+300</strong> if enough Crowd guesses hit the secret target.<br />
                    <strong>Escape:</strong> <strong>+100</strong> if you receive fewer Crowd votes than the Bust threshold.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="rules-section">
            <h3>The 5-Round Twist Arc</h3>
            <p>
              <strong>Round 1 &amp; 2:</strong> Classic sliders (0–100% and $0–$100).{' '}
              <strong>Round 3 (Underdog Hijack):</strong> 4 choices—Riggers secretly push the runner-up choice as #1.{' '}
              <strong>Round 4 (The Wiretap):</strong> Before voting, TV flashes 3 names where <em>exactly one</em> is a Rigger.{' '}
              <strong>Round 5 (Callback Finale · 2× Points):</strong> Replays Round 1’s exact challenge with a personal twist naming an escaped Rigger!
            </p>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Got It — Ready to Play
          </button>
        </div>
      </div>
    </div>
  );
};
