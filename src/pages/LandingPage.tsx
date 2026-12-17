import React, { useState } from 'react';
import { HowToPlayModal } from '../components/HowToPlayModal';
import { QrScannerModal } from '../components/QrScannerModal';
import { TutorialVideoModal } from '../components/TutorialVideoModal';

interface LandingPageProps {
  onNavigate: (path: string) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigate }) => {
  const [joinCode, setJoinCode] = useState('');
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [showVideo, setShowVideo] = useState(false);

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

  const joinRoomByCode = async (rawCode: string) => {
    setError(null);
    const code = rawCode.trim().toUpperCase().replace(/[^A-Z]/g, '');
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

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await joinRoomByCode(joinCode);
  };

  return (
    <div className="landing-page">
      <header className="landing-header">
        <div className="brand-mark">
          <img
            src="/icons/icon-192.png"
            alt="Rig the Room icon"
            className="brand-icon-img"
          />
          <span>Rig the Room</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <a
            href="https://jengames.com"
            target="_blank"
            rel="noreferrer"
            className="jengames-exclusive-link"
          >
            Jengames.com Exclusive Game
          </a>
          <button
            id="landing-how-to-play-btn"
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowRules(true)}
          >
            How to Play
          </button>
        </div>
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
              <span className="landing-meta-dot" /> QR Code &amp; Home Screen Ready
            </span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button
              id="landing-watch-video-btn"
              type="button"
              className="btn btn-cobalt"
              onClick={() => setShowVideo(true)}
            >
              ▶ Watch 55s How-to-Play Video
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setShowRules(true)}
            >
              Read the 60s Rules Guide →
            </button>
          </div>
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

          <div className="action-divider">or join on your phone / tablet</div>

          <form className="action-panel-block" onSubmit={handleJoinSubmit}>
            <label className="action-panel-label" htmlFor="landing-code-input">
              Enter 4-Letter Room Code or Scan TV QR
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
            <button
              id="landing-scan-qr-btn"
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowScanner(true)}
            >
              Scan TV QR Code with Camera
            </button>
          </form>

          {error && <div className="landing-error">{error}</div>}
        </section>
      </main>

      <div>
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

        <footer className="jengames-footer-note">
          Rig the Room is a{' '}
          <a href="https://jengames.com" target="_blank" rel="noreferrer">
            Jengames.com Exclusive Game
          </a>
          .
        </footer>
      </div>

      <HowToPlayModal open={showRules} onClose={() => setShowRules(false)} />
      <TutorialVideoModal open={showVideo} onClose={() => setShowVideo(false)} />
      <QrScannerModal
        open={showScanner}
        onDetected={(code) => {
          setShowScanner(false);
          setJoinCode(code);
          joinRoomByCode(code);
        }}
        onClose={() => setShowScanner(false)}
      />
    </div>
  );
};
