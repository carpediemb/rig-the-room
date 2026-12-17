import React, { useState } from 'react';
import { HowToPlayModal } from '../components/HowToPlayModal';

interface LandingPageProps {
  onNavigate: (path: string) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigate }) => {
  const [joinCode, setJoinCode] = useState('');
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showRules, setShowRules] = useState(false);

  const handleCreateRoom = async () => {
    setError(null);
    setCreating(true);
    try {
      const res = await fetch('/api/rooms', { method: 'POST' });
      if (!res.ok) {
        throw new Error('Could not create a room. Please try again.');
      }
      const data = (await res.json()) as { roomCode: string; hostToken: string };
      try {
        sessionStorage.setItem(`rig_the_room_host_${data.roomCode}`, data.hostToken);
      } catch {
        // ignore
      }
      onNavigate(`/host?code=${data.roomCode}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start a new game.');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const code = joinCode.trim().toUpperCase().replace(/[^A-Z]/g, '');
    if (code.length !== 4) {
      setError('Enter the 4-letter room code shown on the TV screen.');
      return;
    }

    setJoining(true);
    try {
      const res = await fetch(`/api/rooms/${code}`);
      if (!res.ok) {
        setError(`Room "${code}" wasn’t found. Double-check the code on the Host screen.`);
        return;
      }
      onNavigate(`/play?code=${code}`);
    } catch {
      setError('Network error while checking that room code.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="landing-page">
      <header className="landing-header">
        <div className="brand-mark">
          <span className="brand-emblem" aria-hidden="true">
            R
          </span>
          <span>Rig the Room</span>
        </div>
        <button
          id="landing-how-to-play-btn"
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setShowRules(true)}
        >
          How to Play
        </button>
      </header>

      <main className="landing-hero">
        <section className="landing-copy">
          <h1>Answer Honestly. Then Rig the Room.</h1>
          <p className="landing-lead">
            The real-time social manipulation party game for TV and smartphones. Everyone sets the
            room’s honest average in secret—then a few hidden Riggers try to talk the room into
            guessing way off target.
          </p>

          <div className="landing-meta-strip">
            <span>
              <span className="landing-meta-dot" /> 4–20+ Players
            </span>
            <span>
              <span className="landing-meta-dot" /> 5 Rounds · ~15 Mins
            </span>
            <span>
              <span className="landing-meta-dot" /> No App Downloads
            </span>
          </div>

          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setShowRules(true)}
          >
            New here? Read the 60-second Rules Guide →
          </button>
        </section>

        <section className="landing-actions-card" aria-label="Start or join a game">
          <div className="action-panel-block">
            <span className="action-panel-label">Shared TV / Laptop Screen</span>
            <button
              id="host-game-btn"
              type="button"
              className="btn btn-primary btn-lg"
              onClick={handleCreateRoom}
              disabled={creating}
            >
              {creating ? 'Opening Studio Room...' : 'Host a Game on This Screen'}
            </button>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Displays the QR code, live timers, animated reveals, and sound effects for everyone.
            </p>
          </div>

          <div className="action-divider">or join on your phone</div>

          <form className="action-panel-block" onSubmit={handleJoinSubmit}>
            <label className="action-panel-label" htmlFor="landing-code-input">
              Have a 4-Letter Room Code?
            </label>
            <div className="join-inline-form">
              <input
                id="landing-code-input"
                className="code-input"
                type="text"
                maxLength={4}
                autoComplete="off"
                placeholder="ABCD"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
              />
              <button
                id="join-game-btn"
                type="submit"
                className="btn btn-cobalt"
                disabled={joining || joinCode.trim().length < 4}
              >
                {joining ? 'Joining...' : 'Join Game'}
              </button>
            </div>
          </form>

          {error && <div className="landing-error">{error}</div>}
        </section>
      </main>

      <section className="landing-how-strip" aria-label="Quick game overview">
        <div className="how-step-tile">
          <div className="how-step-num">STEP 01 · BLUE</div>
          <h3>Answer for Yourself</h3>
          <p>Everyone secretly answers an opinion question. The honest average is frozen.</p>
        </div>
        <div className="how-step-tile">
          <div className="how-step-num">STEP 02 · SECRET</div>
          <h3>Roles Are Dealt</h3>
          <p>Most are the Crowd. 1–4 secret Riggers see partners and a target threshold.</p>
        </div>
        <div className="how-step-tile">
          <div className="how-step-num">STEP 03 · AMBER</div>
          <h3>Bluff &amp; Guess</h3>
          <p>Debate out loud—lying is encouraged—then lock in your guess of the room average.</p>
        </div>
        <div className="how-step-tile">
          <div className="how-step-num">STEP 04 · REVEAL</div>
          <h3>Accuse &amp; Unmask</h3>
          <p>Vote on who rigged the room and watch the 6-beat story reveal unfold on TV.</p>
        </div>
      </section>

      <HowToPlayModal open={showRules} onClose={() => setShowRules(false)} />
    </div>
  );
};
