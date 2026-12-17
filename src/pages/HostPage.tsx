import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getScalingRules, MIN_PLAYERS } from '@shared/engine';
import { formatScaleValue } from '@shared/prompts';
import type {
  ClientToServerMessage,
  CustomPromptInput,
  HostRoomState,
  ServerToClientMessage,
} from '@shared/types';
import { ChoiceBarPlot } from '../components/ChoiceBarPlot';
import { CustomPromptsModal } from '../components/CustomPromptsModal';
import { HowToPlayModal } from '../components/HowToPlayModal';
import { LobbyBriefing } from '../components/LobbyBriefing';
import { NumberLinePlot } from '../components/NumberLinePlot';
import { TutorialVideoModal } from '../components/TutorialVideoModal';
import { generateQrDataUrl } from '../lib/qrcode';
import {
  type ConnectionStatus,
  loadHostSession,
  RoomSocket,
  saveHostSession,
} from '../lib/socket';
import { sound } from '../lib/sound';
import { useRemainingSeconds } from '../lib/timer';

interface HostPageProps {
  initialRoomCode: string | null;
  onNavigate: (path: string) => void;
}

const CHOICE_LETTERS = ['A', 'B', 'C', 'D'];

export const HostPage: React.FC<HostPageProps> = ({ initialRoomCode, onNavigate }) => {
  const [roomCode, setRoomCode] = useState<string | null>(initialRoomCode);
  const [state, setState] = useState<HostRoomState | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [error, setError] = useState<string | null>(null);
  const [qrUrl, setQrUrl] = useState<string>('');
  const [muted, setMuted] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showCustomPrompts, setShowCustomPrompts] = useState(false);
  const [showKickPanel, setShowKickPanel] = useState(false);
  const [showJoinQr, setShowJoinQr] = useState(false);
  const [showVideo, setShowVideo] = useState(false);
  const [countdownRevealedCount, setCountdownRevealedCount] = useState(0);

  const socketRef = useRef<RoomSocket | null>(null);
  const prevPhaseRef = useRef<string | null>(null);
  const prevBeatRef = useRef<number>(0);
  const prevLockedRef = useRef<number>(0);
  const lastTickSecRef = useRef<number | null>(null);

  // Auto-create a room if user landed directly on /host without ?code=
  useEffect(() => {
    if (roomCode) return;
    let active = true;
    fetch('/api/rooms', { method: 'POST' })
      .then((res) => {
        if (!res.ok) throw new Error('Failed to create room.');
        return res.json() as Promise<{ roomCode: string; hostToken: string }>;
      })
      .then((data) => {
        if (!active) return;
        saveHostSession(data.roomCode, data.hostToken);
        setRoomCode(data.roomCode);
        window.history.replaceState({}, '', `/host?code=${data.roomCode}`);
      })
      .catch(() => {
        if (active) setError('Could not initialize a game room. Try refreshing.');
      });
    return () => {
      active = false;
    };
  }, [roomCode]);

  // Generate QR code once roomCode is ready
  const joinUrl = useMemo(() => {
    if (!roomCode) return '';
    return `${window.location.origin}/play?code=${roomCode}`;
  }, [roomCode]);

  useEffect(() => {
    if (!joinUrl) return;
    generateQrDataUrl(joinUrl)
      .then(setQrUrl)
      .catch(() => {});
  }, [joinUrl]);

  // Sync reduced motion attribute on root element
  useEffect(() => {
    document.documentElement.dataset.reducedMotion = reducedMotion ? 'true' : 'false';
    return () => {
      delete document.documentElement.dataset.reducedMotion;
    };
  }, [reducedMotion]);

  // Connect WebSocket
  useEffect(() => {
    if (!roomCode) return;

    const sock = new RoomSocket({
      roomCode,
      onStatusChange: setStatus,
      onOpen: (send) => {
        const hostToken = loadHostSession(roomCode) ?? undefined;
        send({ type: 'HOST_CONNECT', hostToken });
      },
      onMessage: (msg: ServerToClientMessage) => {
        if (msg.type === 'STATE' && msg.state.roleView === 'HOST') {
          if (msg.hostToken) {
            saveHostSession(roomCode, msg.hostToken);
          }
          setError(null);
          setState(msg.state);
        } else if (msg.type === 'ERROR') {
          setError(msg.message);
        }
      },
    });
    socketRef.current = sock;
    return () => {
      sock.close();
      socketRef.current = null;
    };
  }, [roomCode]);

  const send = useCallback((msg: ClientToServerMessage) => {
    sound.unlock();
    socketRef.current?.send(msg);
  }, []);

  const remainingSec = useRemainingSeconds(
    state?.phaseEndsAt ?? null,
    state?.serverNow ?? Date.now(),
    state?.paused ?? false,
    state?.remainingMsWhenPaused ?? null
  );

  // Audio cues synchronized with phase transitions, locks, countdown ticks, and reveal beats
  useEffect(() => {
    if (!state) return;

    if (prevPhaseRef.current && prevPhaseRef.current !== state.phase) {
      if (state.phase === 'ACCUSATION' && state.wiretapIntel) {
        sound.wiretapAlert();
      } else if (state.phase === 'ACCUSATION') {
        state.anonymousGuesses.slice(0, 6).forEach((_, i) => {
          window.setTimeout(() => sound.dotPop(i), i * 85);
        });
      } else if (state.phase !== 'REVEAL') {
        sound.phaseShift();
      }
    }
    prevPhaseRef.current = state.phase;

    if (state.lockedCount > prevLockedRef.current && state.phase !== 'LOBBY') {
      sound.lockChime();
    }
    prevLockedRef.current = state.lockedCount;
  }, [state]);

  // Countdown tick sound for last 5 seconds
  useEffect(() => {
    if (!state || state.paused || remainingSec === null) return;
    if (
      state.phase === 'PERSONAL_ANSWER' ||
      state.phase === 'DEBATE' ||
      state.phase === 'PREDICTION' ||
      state.phase === 'ACCUSATION'
    ) {
      if (remainingSec <= 5 && remainingSec > 0 && lastTickSecRef.current !== remainingSec) {
        sound.tick(remainingSec <= 3);
      }
      lastTickSecRef.current = remainingSec;
    }
  }, [remainingSec, state]);

  // Reveal beat audio + Beat 4 one-by-one dramatic countdown animation!
  useEffect(() => {
    if (!state || state.phase !== 'REVEAL' || !state.reveal) {
      prevBeatRef.current = 0;
      setCountdownRevealedCount(0);
      return;
    }

    const beat = state.revealBeat;
    if (beat !== prevBeatRef.current) {
      prevBeatRef.current = beat;

      if (beat === 1) {
        if (state.reveal.topSuspect?.busted) sound.bustBuzzer();
        else sound.revealSting();
      } else if (beat === 2 || beat === 3) {
        sound.revealSting();
      } else if (beat === 5) {
        if (state.reveal.mission.missionSucceeded) sound.heistFanfare();
        else sound.crowdWin();
      }
    }

    if (beat === 4) {
      const list = state.reveal.countdownOrder;
      if (list.length === 0) {
        setCountdownRevealedCount(0);
        return;
      }
      setCountdownRevealedCount(0);
      const timers: number[] = [];
      let elapsed = 350;
      list.forEach((_, idx) => {
        // Dramatic pause right before the final qualifying guess!
        const isFinal = idx === list.length - 1 && list.length > 1;
        elapsed += isFinal ? 1250 : 680;
        const t = window.setTimeout(() => {
          setCountdownRevealedCount(idx + 1);
          sound.dotPop(idx + 2);
        }, elapsed);
        timers.push(t);
      });
      return () => timers.forEach((t) => window.clearTimeout(t));
    } else if (beat > 4) {
      setCountdownRevealedCount(state.reveal.countdownOrder.length);
    }
  }, [state?.phase, state?.revealBeat, state?.reveal]);

  // Keyboard shortcut: Space / ArrowRight advances Reveal beat cleanly
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (showRules || showCustomPrompts || state?.briefingSlide !== null) return;
      if (state?.phase === 'REVEAL' && (e.key === ' ' || e.key === 'ArrowRight')) {
        e.preventDefault();
        send({ type: 'HOST_NEXT_STEP' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state?.phase, state?.briefingSlide, showRules, showCustomPrompts, send]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    sound.setMuted(next);
  };

  if (!state) {
    return (
      <div className="host-shell" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div className="tv-stage-card tv-centered-stage" style={{ maxWidth: 520 }}>
          <div className="tv-phase-kicker">RIG THE ROOM · HOST SCREEN</div>
          <h2>{error ? 'Connection Issue' : 'Setting up Studio Room...'}</h2>
          {error && <p style={{ color: '#fca5a5' }}>{error}</p>}
          <button type="button" className="btn btn-secondary" onClick={() => onNavigate('/')}>
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  const scalingPreview = getScalingRules(Math.max(MIN_PLAYERS, state.players.length));
  const poppedQualifyingSet =
    state.phase === 'REVEAL' && state.reveal
      ? new Set(
          state.reveal.countdownOrder
            .slice(0, state.revealBeat >= 5 ? state.reveal.countdownOrder.length : countdownRevealedCount)
            .map((e) => e.playerId)
        )
      : undefined;

  const isFinale = state.roundNumber === 5;

  return (
    <div className="host-shell" onClick={() => sound.unlock()}>
      {/* Top Broadcast Bar */}
      <header className="host-topbar">
        <div className="host-brand-group">
          <div className="brand-mark">
            <img src="/icons/icon-192.png" alt="Rig the Room icon" className="brand-icon-img" />
            <span>Rig the Room</span>
          </div>
          <a
            href="https://jengames.com"
            target="_blank"
            rel="noreferrer"
            className="jengames-exclusive-link"
          >
            Jengames.com Exclusive Game
          </a>
          <div className="host-room-badge">
            <span className="label">Room</span>
            <span className="code">{state.roomCode}</span>
          </div>
          {state.roundNumber > 0 && state.phase !== 'FINAL_PODIUM_AND_AWARDS' && (
            <div className={`host-round-pill ${isFinale ? 'finale' : ''}`}>
              ROUND {state.roundNumber} / {state.totalRounds}
              {isFinale ? ' · 2× FINALE' : ''}
            </div>
          )}
        </div>

        <div className="host-timer-box">
          {status === 'reconnecting' && (
            <span className="host-round-pill" style={{ color: 'var(--amber-500)' }}>
              Reconnecting...
            </span>
          )}
          {remainingSec !== null && state.phase !== 'LOBBY' && state.phase !== 'FINAL_PODIUM_AND_AWARDS' && (
            <div
              className={`host-timer tabular ${
                state.paused ? 'paused' : remainingSec <= 5 ? 'urgent' : ''
              }`}
              aria-live="off"
            >
              {state.paused ? `PAUSED · ${remainingSec}s` : `${remainingSec}s`}
            </div>
          )}
        </div>
      </header>

      {/* Main Broadcast Stage */}
      <main className="host-stage">
        {state.noticeBanner && <div className="host-notice-banner">{state.noticeBanner}</div>}
        {error && <div className="landing-error">{error}</div>}

        {/* LOBBY */}
        {state.phase === 'LOBBY' &&
          (state.briefingSlide !== null ? (
            <LobbyBriefing
              slide={state.briefingSlide}
              onChangeSlide={(slide) => send({ type: 'HOST_SET_BRIEFING', slide })}
            />
          ) : (
            <div className="lobby-grid">
              <section className="lobby-join-card">
                <div className="tv-phase-kicker">SCAN TO JOIN ON YOUR PHONE</div>
                <div className="lobby-qr-frame">
                  {qrUrl ? (
                    <img src={qrUrl} alt={`QR code to join room ${state.roomCode}`} />
                  ) : (
                    <span style={{ color: '#0c0f15' }}>Generating QR...</span>
                  )}
                </div>
                <div className="lobby-big-code">{state.roomCode}</div>
                <div className="lobby-join-url">{window.location.host}/play</div>
                <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                  No app download required. Open your camera or type the code at{' '}
                  <strong>{window.location.host}</strong>.
                </p>
              </section>

              <section className="lobby-roster-card">
                <div>
                  <div className="lobby-roster-header">
                    <h2>Players Joined ({state.players.length})</h2>
                    <span className="lobby-scaling-note">
                      {state.players.length < MIN_PLAYERS
                        ? `Need at least ${MIN_PLAYERS} players to start (${MIN_PLAYERS - state.players.length} more)`
                        : `${scalingPreview.isSmallGroup ? 'Small-Group Mode · ' : ''}${scalingPreview.riggerCount} ${
                            scalingPreview.riggerCount === 1 ? 'Rigger' : 'Riggers'
                          } · ${scalingPreview.crowdCount} Crowd · Bust at ${scalingPreview.bustThreshold} votes`}
                    </span>
                  </div>
                </div>

                {state.players.length === 0 ? (
                  <div
                    style={{
                      flex: 1,
                      display: 'grid',
                      placeItems: 'center',
                      textAlign: 'center',
                      padding: 32,
                      color: 'var(--text-muted)',
                    }}
                  >
                    <div>
                      <p style={{ fontSize: '1.25rem', color: 'var(--text-secondary)', marginBottom: 8 }}>
                        Waiting for players to scan the QR code...
                      </p>
                      <p>First time playing? Run the 60-second TV Briefing below while everyone joins!</p>
                    </div>
                  </div>
                ) : (
                  <div className="lobby-player-grid">
                    {state.players.map((p) => (
                      <div
                        key={p.id}
                        className={`lobby-player-chip ${p.connected ? '' : 'offline'}`}
                      >
                        <div className="lobby-player-id">
                          <span className="badge-symbol">{p.badgeIcon}</span>
                          <span className="lobby-player-name">{p.displayName}</span>
                        </div>
                        <button
                          type="button"
                          className="kick-x-btn"
                          title={`Remove ${p.displayName}`}
                          aria-label={`Remove ${p.displayName}`}
                          onClick={() => send({ type: 'HOST_KICK_PLAYER', playerId: p.id })}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="lobby-footer-bar">
                  <div className="lobby-toggles">
                    <button
                      id="lobby-video-btn"
                      type="button"
                      className="btn btn-cobalt btn-sm"
                      onClick={() => setShowVideo(true)}
                    >
                      ▶ 55s Tutorial Video
                    </button>
                    <button
                      id="lobby-briefing-btn"
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => send({ type: 'HOST_SET_BRIEFING', slide: 0 })}
                    >
                      6-Slide Briefing
                    </button>
                    <button
                      id="custom-prompts-btn"
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setShowCustomPrompts(true)}
                    >
                      Custom Prompts ({state.customPrompts.length})
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() =>
                        send({
                          type: 'HOST_UPDATE_SETTINGS',
                          settings: { wiretapEnabled: !state.settings.wiretapEnabled },
                        })
                      }
                    >
                      R4 Wiretap: {state.settings.wiretapEnabled ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() =>
                        send({
                          type: 'HOST_UPDATE_SETTINGS',
                          settings: { autoReveal: !state.settings.autoReveal },
                        })
                      }
                    >
                      Reveal: {state.settings.autoReveal ? 'Auto' : 'Manual'}
                    </button>
                  </div>

                  <button
                    id="host-start-game-btn"
                    type="button"
                    className="btn btn-primary btn-lg"
                    disabled={state.players.length < MIN_PLAYERS}
                    onClick={() => send({ type: 'HOST_START_GAME' })}
                  >
                    Start 5-Round Match
                  </button>
                </div>
              </section>
            </div>
          ))}

        {/* STEP 1: PERSONAL ANSWER */}
        {state.phase === 'PERSONAL_ANSWER' && state.currentPrompt && (
          <section className="tv-stage-card blue-band animate-in">
            <div className="tv-phase-kicker blue">
              STEP 1 · PERSONAL ANSWER — BE HONEST! ANSWER FOR YOURSELF.
            </div>
            <h1 className="tv-prompt-headline">{state.currentPrompt.text}</h1>

            {state.currentPrompt.kind === 'SLIDER' ? (
              <div className="tv-scale-bar-preview">
                <div>
                  <div className="tv-scale-end">
                    {formatScaleValue(state.currentPrompt.min, state.currentPrompt.format)}
                  </div>
                  {state.currentPrompt.lowLabel && (
                    <div className="tv-scale-caption">{state.currentPrompt.lowLabel}</div>
                  )}
                </div>
                <div className="tv-scale-line" />
                <div style={{ textAlign: 'right' }}>
                  <div className="tv-scale-end">
                    {formatScaleValue(state.currentPrompt.max, state.currentPrompt.format)}
                  </div>
                  {state.currentPrompt.highLabel && (
                    <div className="tv-scale-caption">{state.currentPrompt.highLabel}</div>
                  )}
                </div>
              </div>
            ) : (
              <div className="tv-choices-grid">
                {state.currentPrompt.options.map((opt, idx) => (
                  <div key={opt.id} className="tv-choice-card">
                    <span className="tv-choice-letter">{CHOICE_LETTERS[idx]}</span>
                    <span>{opt.label}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="tv-lock-progress">
              <div className="tv-lock-count">
                LOCKED IN: {state.lockedCount} / {state.activeCount}
              </div>
              <div className="tv-player-dots-strip">
                {state.players
                  .filter((p) => p.status === 'ACTIVE')
                  .map((p) => (
                    <span key={p.id} className={`tv-lock-pill ${p.locked ? 'locked' : ''}`}>
                      {p.badgeIcon} {p.displayName} {p.locked ? '✓' : ''}
                    </span>
                  ))}
              </div>
            </div>
          </section>
        )}

        {/* STEP 2: SILENT ROLE PEEK */}
        {state.phase === 'ROLE_PEEK' && (
          <section className="tv-stage-card tv-centered-stage animate-in">
            <div className="tv-phase-kicker">THE ROOM TRUTH IS FROZEN IN SECRET</div>
            <h1 className="tv-prompt-headline">Check your phones quietly...</h1>
            <p className="tv-subtitle">
              Shield your screen and hold to peek at your role. Keep a straight face—Debate starts
              in seconds!
            </p>
          </section>
        )}

        {/* STEP 3: DEBATE */}
        {state.phase === 'DEBATE' && state.currentPrompt && (
          <section className="tv-stage-card animate-in">
            <div className="tv-phase-kicker">STEP 3 · DEBATE OUT LOUD — LYING IS ENCOURAGED</div>
            <h1 className="tv-prompt-headline">{state.currentPrompt.text}</h1>

            {state.debateSubPhase === 'HUDDLE' ? (
              <div className="debate-callout-box huddle">
                <div>
                  <div className="tv-phase-kicker amber">NEIGHBOR HUDDLE (10s)</div>
                  <p style={{ fontSize: '1.45rem', fontWeight: 700, marginTop: 4 }}>
                    Turn to the person next to you—what did you answer?
                  </p>
                </div>
                <span className="mono" style={{ fontSize: '1.1rem', color: '#fcd34d' }}>
                  Open Room debate next →
                </span>
              </div>
            ) : (
              <div className="debate-callout-box">
                <div>
                  <div className="tv-phase-kicker">OPEN ROOM DISCUSSION</div>
                  <p style={{ fontSize: '1.3rem', fontWeight: 600, marginTop: 4 }}>
                    What did this room <em>honestly</em> average in Step 1—and who is bluffing?
                  </p>
                </div>

                {state.openingTakes.length > 0 && (
                  <div>
                    <div
                      className="mono"
                      style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: 8 }}
                    >
                      OPENING TAKES — HEAR FROM THEM FIRST:
                    </div>
                    <div className="debate-speakers">
                      {state.openingTakes.map((sp) => (
                        <span key={sp.id} className="speaker-badge">
                          <span className="badge-symbol">{sp.badgeIcon}</span> {sp.displayName}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* STEP 4: PREDICTION */}
        {state.phase === 'PREDICTION' && state.currentPrompt && (
          <section className="tv-stage-card amber-band animate-in">
            <div className="tv-phase-kicker amber">STEP 4 · GUESS THE ROOM</div>
            <h1 className="tv-prompt-headline">
              {state.currentPrompt.kind === 'SLIDER'
                ? 'Lock in your guess: What did the ROOM originally average?'
                : 'Lock in your guess: Which choice won Step 1?'}
            </h1>
            <p className="tv-subtitle">{state.currentPrompt.text}</p>

            <div className="tv-lock-progress">
              <div className="tv-lock-count">
                GUESSES LOCKED: {state.lockedCount} / {state.activeCount}
              </div>
              <div className="tv-player-dots-strip">
                {state.players
                  .filter((p) => p.status === 'ACTIVE')
                  .map((p) => (
                    <span key={p.id} className={`tv-lock-pill ${p.locked ? 'locked' : ''}`}>
                      {p.badgeIcon} {p.displayName} {p.locked ? '✓' : ''}
                    </span>
                  ))}
              </div>
            </div>
          </section>
        )}

        {/* STEP 5: ACCUSATION */}
        {state.phase === 'ACCUSATION' && state.currentPrompt && (
          <section className="tv-stage-card crimson-band animate-in">
            <div className="tv-phase-kicker">
              STEP 5 · ACCUSE A SUSPECT — ALL GUESSES DROPPED ANONYMOUSLY
            </div>

            {state.wiretapIntel && (
              <div className="wiretap-banner">
                <div>
                  <div className="wiretap-title">WIRE-TAP INTEL INTERCEPTED</div>
                  <div className="wiretap-desc">
                    Exactly ONE of these 3 players is a Rigger (everyone remains eligible):
                  </div>
                </div>
                <div className="wiretap-suspects">
                  {state.wiretapIntel.suspects.map((s) => (
                    <span key={s.id} className="wiretap-chip">
                      <span className="badge-symbol">{s.badgeIcon}</span> {s.displayName}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {state.currentPrompt.kind === 'SLIDER' ? (
              <NumberLinePlot
                prompt={state.currentPrompt}
                mode="ANONYMOUS"
                anonymousGuesses={state.anonymousGuesses}
              />
            ) : (
              <ChoiceBarPlot
                prompt={state.currentPrompt}
                mode="ANONYMOUS"
                anonymousGuesses={state.anonymousGuesses}
              />
            )}

            <div className="tv-lock-progress">
              <div className="tv-lock-count">
                ACCUSATIONS LOCKED: {state.lockedCount} / {state.activeCount}
              </div>
              <span style={{ color: 'var(--text-secondary)', fontSize: '1.05rem' }}>
                Tap 1 suspect on your phone (votes stay hidden until reveal)
              </span>
            </div>
          </section>
        )}

        {/* STEP 6: STAGED 6-BEAT STORY REVEAL */}
        {state.phase === 'REVEAL' && state.reveal && (
          <section className="tv-stage-card animate-in">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
              <div className="tv-phase-kicker">
                ROUND {state.reveal.roundNumber} REVEAL · BEAT {state.revealBeat} OF 6
                {state.reveal.multiplier > 1 ? ' · 2× POINTS' : ''}
              </div>
              <button
                id="host-next-beat-btn"
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => send({ type: 'HOST_NEXT_STEP' })}
              >
                {state.revealBeat < 6 ? 'Next Beat →' : 'Show Scoreboard →'}
              </button>
            </div>

            <div className="reveal-beat-tracker">
              {[1, 2, 3, 4, 5, 6].map((b) => (
                <div
                  key={b}
                  className={`reveal-pip ${
                    b === state.revealBeat ? 'active' : b < state.revealBeat ? 'done' : ''
                  }`}
                />
              ))}
            </div>

            {/* BEAT 1: TOP SUSPECT */}
            {state.revealBeat === 1 && state.reveal.topSuspect && (
              <div className="reveal-hero-banner animate-in">
                <div>
                  <div className="tv-phase-kicker">BEAT 1 · THE TOP SUSPECT</div>
                  <h1 className="tv-prompt-headline" style={{ marginTop: 8 }}>
                    <span className="badge-symbol">{state.reveal.topSuspect.badgeIcon}</span>{' '}
                    {state.reveal.topSuspect.displayName} got{' '}
                    {state.reveal.topSuspect.voteCount}{' '}
                    {state.reveal.topSuspect.voteCount === 1 ? 'vote' : 'votes'}.
                  </h1>
                </div>
                <div
                  className={`reveal-stamp ${
                    state.reveal.topSuspect.busted
                      ? 'busted'
                      : state.reveal.topSuspect.wasRigger
                        ? 'heist'
                        : 'innocent'
                  }`}
                >
                  {state.reveal.topSuspect.busted
                    ? 'BUSTED!'
                    : state.reveal.topSuspect.wasRigger
                      ? 'ESCAPED RIGGER!'
                      : 'INNOCENT!'}
                </div>
              </div>
            )}

            {/* BEAT 2: HYPOCRISY / TRUTH */}
            {state.revealBeat === 2 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }} className="animate-in">
                <div className="tv-phase-kicker">BEAT 2 · THE HYPOCRISY &amp; THE FROZEN TRUTH</div>
                <div className="reveal-comparison-grid">
                  {state.reveal.topSuspect && (
                    <div className="reveal-stat-card">
                      <div className="reveal-stat-label">
                        {state.reveal.topSuspect.displayName} ACTUALLY ANSWERED IN STEP 1
                      </div>
                      <div className="reveal-stat-value">
                        {state.reveal.topSuspect.personalAnswerFormatted}
                      </div>
                    </div>
                  )}
                  <div className="reveal-stat-card" style={{ borderColor: 'var(--cobalt-border)' }}>
                    <div className="reveal-stat-label">THE ROOM’S FROZEN STEP 1 TRUTH</div>
                    <div className="reveal-stat-value" style={{ color: '#93c5fd' }}>
                      {state.reveal.frozenTruth.kind === 'SLIDER'
                        ? state.reveal.frozenTruth.frozenMeanFormatted
                        : state.reveal.frozenTruth.winningLabels.join(' / ')}
                    </div>
                  </div>
                </div>

                {state.reveal.callbackComparison && (
                  <div className="callback-compare-strip">
                    <span>
                      CALLBACK SHIFT ({state.reveal.callbackComparison.namedPlayerName} Twist):
                    </span>
                    <span className="mono">
                      Round 1 Avg: {state.reveal.callbackComparison.round1FrozenMeanFormatted} →
                      Round 5 Avg: {state.reveal.callbackComparison.round5FrozenMeanFormatted} (
                      {state.reveal.callbackComparison.delta >= 0 ? '+' : ''}
                      {state.reveal.callbackComparison.delta})
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* BEAT 3: SECRET MISSION UNMASKED */}
            {state.revealBeat === 3 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }} className="animate-in">
                <div className="tv-phase-kicker">BEAT 3 · THE SECRET MISSION UNMASKED</div>
                <h2 style={{ fontSize: 'clamp(1.6rem, 2.5vw, 2.6rem)' }}>
                  {state.reveal.riggers.map((r) => r.displayName).join(' & ')} needed:{' '}
                  <span style={{ color: 'var(--brass-500)' }}>{state.reveal.mission.summary}</span>
                </h2>

                {state.reveal.prompt.kind === 'SLIDER' &&
                state.reveal.frozenTruth.kind === 'SLIDER' ? (
                  <NumberLinePlot
                    prompt={state.reveal.prompt}
                    mode="REVEAL"
                    revealDots={state.reveal.allDots}
                    showFrozenMean
                    frozenMean={state.reveal.frozenTruth.frozenMean}
                    showThreshold
                    direction={state.reveal.mission.direction}
                    threshold={state.reveal.mission.threshold}
                    unmaskRiggerCovers
                  />
                ) : (
                  state.reveal.prompt.kind === 'CHOICE' &&
                  state.reveal.frozenTruth.kind === 'CHOICE' && (
                    <ChoiceBarPlot
                      prompt={state.reveal.prompt}
                      mode="REVEAL"
                      revealDots={state.reveal.allDots}
                      showTruth
                      winningOptionIds={state.reveal.frozenTruth.winningOptionIds}
                      tally={state.reveal.frozenTruth.tally}
                      showTarget
                      targetOptionId={state.reveal.mission.targetOptionId}
                    />
                  )
                )}
              </div>
            )}

            {/* BEAT 4: THE COUNTDOWN */}
            {state.revealBeat === 4 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }} className="animate-in">
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 16 }}>
                  <div className="tv-phase-kicker">BEAT 4 · QUALIFYING CROWD GUESSES</div>
                  <div className="mono" style={{ fontSize: '1.8rem', fontWeight: 700, color: 'var(--brass-500)' }}>
                    {Math.min(countdownRevealedCount, state.reveal.countdownOrder.length)} /{' '}
                    {state.reveal.mission.qualifyingNeeded} NEEDED
                  </div>
                </div>

                {state.reveal.prompt.kind === 'SLIDER' &&
                state.reveal.frozenTruth.kind === 'SLIDER' ? (
                  <NumberLinePlot
                    prompt={state.reveal.prompt}
                    mode="REVEAL"
                    revealDots={state.reveal.allDots}
                    showFrozenMean
                    frozenMean={state.reveal.frozenTruth.frozenMean}
                    showThreshold
                    direction={state.reveal.mission.direction}
                    threshold={state.reveal.mission.threshold}
                    poppedQualifyingIds={poppedQualifyingSet}
                    unmaskRiggerCovers
                  />
                ) : (
                  state.reveal.prompt.kind === 'CHOICE' &&
                  state.reveal.frozenTruth.kind === 'CHOICE' && (
                    <ChoiceBarPlot
                      prompt={state.reveal.prompt}
                      mode="REVEAL"
                      revealDots={state.reveal.allDots}
                      showTruth
                      winningOptionIds={state.reveal.frozenTruth.winningOptionIds}
                      tally={state.reveal.frozenTruth.tally}
                      showTarget
                      targetOptionId={state.reveal.mission.targetOptionId}
                      poppedQualifyingIds={poppedQualifyingSet}
                    />
                  )
                )}

                <div className="countdown-chips-row">
                  {state.reveal.countdownOrder.length === 0 ? (
                    <span style={{ color: 'var(--text-secondary)', fontSize: '1.25rem' }}>
                      ZERO Crowd guesses crossed the Rigger threshold!
                    </span>
                  ) : (
                    state.reveal.countdownOrder
                      .slice(0, countdownRevealedCount)
                      .map((entry, idx) => {
                        const isIronyLast =
                          state.reveal!.punchline.priority === 1 &&
                          idx === state.reveal!.countdownOrder.length - 1;
                        return (
                          <div
                            key={entry.playerId}
                            className={`countdown-chip ${isIronyLast ? 'decisive' : ''}`}
                          >
                            <span>{entry.badgeIcon}</span>
                            <span>{entry.displayName}:</span>
                            <span className="mono">{entry.valueFormatted}</span>
                          </div>
                        );
                      })
                  )}
                </div>
              </div>
            )}

            {/* BEAT 5: DETERMINISTIC STORY PUNCHLINE */}
            {state.revealBeat === 5 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }} className="animate-in">
                <div className="reveal-hero-banner">
                  <div className="tv-phase-kicker">BEAT 5 · THE VERDICT</div>
                  <div
                    className={`reveal-stamp ${
                      state.reveal.mission.missionSucceeded ? 'heist' : 'innocent'
                    }`}
                  >
                    {state.reveal.mission.missionSucceeded ? 'HEIST SUCCEEDED' : 'CROWD HELD THE LINE'}
                  </div>
                </div>

                <div className="punchline-box">
                  <div className="punchline-tag">{state.reveal.punchline.tag}</div>
                  <div className="punchline-headline">{state.reveal.punchline.headline}</div>
                </div>
              </div>
            )}

            {/* BEAT 6: ROUND PAYOUT */}
            {state.revealBeat === 6 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }} className="animate-in">
                <div className="tv-phase-kicker">
                  BEAT 6 · ROUND {state.reveal.roundNumber} PAYOUT — CHECK YOUR PHONE FOR YOUR BREAKDOWN
                </div>

                <div className="payout-two-col">
                  <div className="payout-panel">
                    <h3>The Riggers</h3>
                    {state.reveal.riggers.map((r) => (
                      <div key={r.playerId} className="payout-row">
                        <span>
                          <span className="badge-symbol">{r.badgeIcon}</span> {r.displayName}{' '}
                          <span
                            className="mono"
                            style={{
                              fontSize: '0.82rem',
                              marginLeft: 8,
                              color: r.busted ? '#f87171' : '#6ee7b7',
                            }}
                          >
                            {r.busted ? `BUSTED (${r.voteCount}v)` : `ESCAPED (${r.voteCount}v)`}
                          </span>
                        </span>
                        <span className="payout-points">+{r.totalRoundPoints}</span>
                      </div>
                    ))}
                  </div>

                  <div className="payout-panel">
                    <h3>Top Round Earners</h3>
                    {state.reveal.topEarners.map((e) => (
                      <div key={e.playerId} className="payout-row">
                        <span>
                          <span className="badge-symbol">{e.badgeIcon}</span> {e.displayName}{' '}
                          <span
                            className="mono"
                            style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginLeft: 6 }}
                          >
                            {e.role}
                          </span>
                        </span>
                        <span className="payout-points">+{e.totalRoundPoints}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* SCOREBOARD */}
        {state.phase === 'SCOREBOARD' && (
          <section className="tv-stage-card animate-in">
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <div>
                <div className="tv-phase-kicker">
                  STANDINGS AFTER ROUND {state.roundNumber} OF {state.totalRounds}
                </div>
                <h2 style={{ fontSize: '2.2rem', marginTop: 4 }}>Top 5 Leaderboard</h2>
              </div>
              <span className="mono" style={{ color: 'var(--text-secondary)' }}>
                {state.roundNumber < state.totalRounds
                  ? `Next up: Round ${state.roundNumber + 1}${state.roundNumber === 4 ? ' (2× Finale!)' : ''}`
                  : 'Final Podium & Awards next!'}
              </span>
            </div>

            <div className="leaderboard-list">
              {state.podium.slice(0, 5).map((entry) => {
                const playerObj = state.players.find((p) => p.id === entry.playerId);
                return (
                  <div
                    key={entry.playerId}
                    className={`leaderboard-row ${entry.rank === 1 ? 'first' : ''}`}
                  >
                    <span className="rank-num">#{entry.rank}</span>
                    <span>
                      <span className="badge-symbol">{entry.badgeIcon}</span> {entry.displayName}
                    </span>
                    <span className="delta-badge">
                      {playerObj && playerObj.lastRoundDelta > 0 ? `+${playerObj.lastRoundDelta}` : '—'}
                    </span>
                    <span className="total-pts">{entry.score}</span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* FINAL PODIUM & END-OF-GAME AWARDS */}
        {state.phase === 'FINAL_PODIUM_AND_AWARDS' && (
          <section className="tv-stage-card animate-in">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
              <div>
                <div className="tv-phase-kicker">MATCH COMPLETE · FINAL PODIUM</div>
                <h1 style={{ fontSize: 'clamp(2rem, 3.2vw, 3.2rem)' }}>
                  {state.podium[0]
                    ? `${state.podium[0].displayName} Wins the Room!`
                    : 'Final Standings'}
                </h1>
              </div>
              <button
                id="host-rematch-btn"
                type="button"
                className="btn btn-primary btn-lg"
                onClick={() => send({ type: 'HOST_REMATCH' })}
              >
                Play Rematch (Keep Players)
              </button>
            </div>

            <div className="podium-grid">
              {[state.podium[1], state.podium[0], state.podium[2]]
                .filter(Boolean)
                .map((entry) => (
                  <div
                    key={entry.playerId}
                    className={`podium-card ${entry.rank === 1 ? 'champion' : ''}`}
                  >
                    <div className="mono" style={{ color: 'var(--brass-500)', fontWeight: 700 }}>
                      {entry.rank === 1 ? '★ CHAMPION · #1' : `#${entry.rank}`}
                    </div>
                    <div style={{ fontSize: '1.8rem', fontWeight: 800 }}>
                      <span className="badge-symbol">{entry.badgeIcon}</span> {entry.displayName}
                    </div>
                    <div className="mono" style={{ fontSize: '1.6rem', color: 'var(--text-secondary)' }}>
                      {entry.score} pts
                    </div>
                  </div>
                ))}
            </div>

            {state.awards.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="tv-phase-kicker">POST-MATCH AWARDS</div>
                <div className="awards-grid">
                  {state.awards.map((award) => (
                    <div key={award.id} className="award-card">
                      <div className="award-title">{award.title}</div>
                      <div className="award-desc">{award.description}</div>
                      <div className="award-winners">
                        {award.winners.map((w) => `${w.badgeIcon} ${w.displayName}`).join(' & ')}
                      </div>
                      <div className="award-stat">{award.winners[0]?.statLabel}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Discreet Host Control Dock */}
      <footer className="host-dock">
        <div className="host-dock-group">
          {state.phase !== 'LOBBY' && state.phase !== 'FINAL_PODIUM_AND_AWARDS' && (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => send({ type: 'HOST_TOGGLE_PAUSE' })}
              >
                {state.paused ? '▶ Resume Timer' : '⏸ Pause Timer'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => send({ type: 'HOST_NEXT_STEP' })}
              >
                Skip / Next →
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowKickPanel((v) => !v)}
              >
                Manage Players ({state.players.length})
              </button>
            </>
          )}
          {state.phase !== 'LOBBY' && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => send({ type: 'HOST_REMATCH' })}
            >
              Reset / Rematch
            </button>
          )}
        </div>

        <div className="host-dock-group">
          {state.phase !== 'LOBBY' && (
            <button
              id="host-show-qr-btn"
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowJoinQr(true)}
            >
              Show Join QR
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowRules(true)}
          >
            ? Rules
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={toggleMute}>
            {muted ? 'Audio: Muted' : 'Audio: On'}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setReducedMotion((v) => !v)}
          >
            Motion: {reducedMotion ? 'Reduced' : 'Full'}
          </button>
        </div>
      </footer>

      {/* Mid-Game Join QR Modal for Late Joiners */}
      {showJoinQr && (
        <div className="modal-backdrop" onClick={() => setShowJoinQr(false)}>
          <div className="modal-panel" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Join Room {state.roomCode}</h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowJoinQr(false)}
              >
                Close
              </button>
            </div>
            <div className="modal-body" style={{ alignItems: 'center', textAlign: 'center' }}>
              <div className="lobby-qr-frame">
                {qrUrl ? (
                  <img src={qrUrl} alt={`QR code to join room ${state.roomCode}`} />
                ) : (
                  <span style={{ color: '#0c0f15' }}>Generating QR...</span>
                )}
              </div>
              <div className="lobby-big-code">{state.roomCode}</div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
                Late joiners who scan this QR code enter the queue and automatically play starting
                next round!
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Kick AFK Players Drawer Modal */}
      {showKickPanel && (
        <div className="modal-backdrop" onClick={() => setShowKickPanel(false)}>
          <div className="modal-panel" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Manage Players</h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowKickPanel(false)}
              >
                Close
              </button>
            </div>
            <div className="modal-body">
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                Kick an AFK player to prevent waiting on timers. Remaining players continue cleanly.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {state.players.map((p) => (
                  <div key={p.id} className="custom-prompt-item">
                    <span>
                      <span className="badge-symbol">{p.badgeIcon}</span> {p.displayName}{' '}
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                        ({p.connected ? p.status : 'Offline'})
                      </span>
                    </span>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => send({ type: 'HOST_KICK_PLAYER', playerId: p.id })}
                    >
                      Kick
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <HowToPlayModal open={showRules} onClose={() => setShowRules(false)} />
      <TutorialVideoModal open={showVideo} onClose={() => setShowVideo(false)} />
      <CustomPromptsModal
        open={showCustomPrompts}
        customPrompts={state.customPrompts}
        onAdd={(prompt: CustomPromptInput) => send({ type: 'HOST_ADD_CUSTOM_PROMPT', prompt })}
        onRemove={(promptId: string) => send({ type: 'HOST_REMOVE_CUSTOM_PROMPT', promptId })}
        onClose={() => setShowCustomPrompts(false)}
      />
    </div>
  );
};
