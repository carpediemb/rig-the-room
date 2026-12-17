import React, { useCallback, useEffect, useRef, useState } from 'react';
import { formatScaleValue } from '@shared/prompts';
import type {
  ClientToServerMessage,
  PlayerRoomState,
  ServerToClientMessage,
} from '@shared/types';
import { HowToPlayModal } from '../components/HowToPlayModal';
import { QrScannerModal } from '../components/QrScannerModal';
import { RolePeekCard } from '../components/RolePeekCard';
import {
  clearPlayerSession,
  type ConnectionStatus,
  loadPlayerSession,
  RoomSocket,
  savePlayerSession,
} from '../lib/socket';
import { useRemainingSeconds } from '../lib/timer';

interface PlayPageProps {
  initialRoomCode: string | null;
  onNavigate: (path: string) => void;
}

const CHOICE_LETTERS = ['A', 'B', 'C', 'D'];

export const PlayPage: React.FC<PlayPageProps> = ({ initialRoomCode, onNavigate }) => {
  const [roomCodeInput, setRoomCodeInput] = useState(
    (initialRoomCode ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4)
  );
  const [nameInput, setNameInput] = useState('');
  const [activeCode, setActiveCode] = useState<string | null>(null);
  const [pendingName, setPendingName] = useState<string>('');
  const [pendingToken, setPendingToken] = useState<string | undefined>(undefined);

  const [state, setState] = useState<PlayerRoomState | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('closed');
  const [error, setError] = useState<string | null>(null);
  const [kickedMsg, setKickedMsg] = useState<string | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [showScanner, setShowScanner] = useState(false);

  // Local input states for Step 1 (Personal Answer) and Step 4 (Prediction)
  const [sliderValue, setSliderValue] = useState<number>(50);
  const [sliderTouched, setSliderTouched] = useState<boolean>(false);
  const [choiceValue, setChoiceValue] = useState<string | null>(null);
  const [checkingRoom, setCheckingRoom] = useState(false);

  const socketRef = useRef<RoomSocket | null>(null);
  const resetKeyRef = useRef<string>('');

  // Auto-reconnect if saved session exists for the ?code= in URL!
  useEffect(() => {
    if (!initialRoomCode) return;
    const clean = initialRoomCode.toUpperCase().replace(/[^A-Z]/g, '');
    if (clean.length !== 4) return;
    const saved = loadPlayerSession(clean);
    if (saved) {
      setActiveCode(clean);
      setPendingName(saved.displayName);
      setPendingToken(saved.token);
    }
  }, [initialRoomCode]);

  // Reset local slider / choice controls whenever entering a fresh prompt phase
  useEffect(() => {
    if (!state) return;
    const key = `${state.roundNumber}:${state.phase}:${state.currentPrompt?.id ?? ''}`;
    if (resetKeyRef.current !== key) {
      resetKeyRef.current = key;
      const mid =
        state.currentPrompt?.kind === 'SLIDER'
          ? Math.round((state.currentPrompt.min + state.currentPrompt.max) / 2)
          : 50;
      setSliderValue(mid);
      setSliderTouched(false);
      setChoiceValue(null);
    }
  }, [state]);

  // Open WebSocket when activeCode is committed
  useEffect(() => {
    if (!activeCode) return;

    const sock = new RoomSocket({
      roomCode: activeCode,
      onStatusChange: setStatus,
      onOpen: (send) => {
        const saved = loadPlayerSession(activeCode);
        send({
          type: 'PLAYER_JOIN',
          name: pendingName || saved?.displayName || 'Player',
          token: pendingToken ?? saved?.token,
        });
      },
      onMessage: (msg: ServerToClientMessage) => {
        if (msg.type === 'STATE' && msg.state.roleView === 'PLAYER') {
          setError(null);
          setState(msg.state);
          savePlayerSession({
            roomCode: msg.state.roomCode,
            playerId: msg.state.playerId,
            token: msg.state.playerToken,
            displayName: msg.state.displayName,
          });
        } else if (msg.type === 'ERROR') {
          setError(msg.message);
          if (msg.code === 'ROOM_NOT_FOUND') {
            clearPlayerSession(activeCode);
            setActiveCode(null);
          }
        } else if (msg.type === 'KICKED') {
          clearPlayerSession(activeCode);
          setKickedMsg(msg.message);
          setState(null);
          setActiveCode(null);
        }
      },
    });
    socketRef.current = sock;
    return () => {
      sock.close();
      socketRef.current = null;
    };
  }, [activeCode, pendingName, pendingToken]);

  const send = useCallback((msg: ClientToServerMessage) => {
    socketRef.current?.send(msg);
  }, []);

  const remainingSec = useRemainingSeconds(
    state?.phaseEndsAt ?? null,
    state?.serverNow ?? Date.now(),
    state?.paused ?? false,
    state?.remainingMsWhenPaused ?? null
  );

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setKickedMsg(null);
    const code = roomCodeInput.trim().toUpperCase().replace(/[^A-Z]/g, '');
    const cleanedName = nameInput.trim();

    if (code.length !== 4) {
      setError('Enter the 4-letter room code shown on the TV.');
      return;
    }
    if (!cleanedName) {
      setError('Enter your name so the room knows who you are.');
      return;
    }

    setCheckingRoom(true);
    try {
      const res = await fetch(`/api/rooms/${code}`);
      if (!res.ok) {
        setError(`Room "${code}" wasn’t found. Check the TV screen and try again.`);
        return;
      }
      const saved = loadPlayerSession(code);
      setPendingName(cleanedName);
      setPendingToken(saved?.token);
      setActiveCode(code);
      window.history.replaceState({}, '', `/play?code=${code}`);
    } catch {
      setError('Could not reach the game server. Check your connection.');
    } finally {
      setCheckingRoom(false);
    }
  };

  // Join Screen (before connected into a room)
  if (!state) {
    return (
      <div className="play-shell">
        <header className="play-header">
          <button type="button" className="brand-mark" onClick={() => onNavigate('/')}>
            <img src="/icons/icon-192.png" alt="Rig the Room icon" className="brand-icon-img" />
            <span>Rig the Room</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowRules(true)}
          >
            ? Rules
          </button>
        </header>

        <main className="play-main">
          {kickedMsg && <div className="landing-error">{kickedMsg}</div>}
          {error && <div className="landing-error">{error}</div>}

          {activeCode && status === 'connecting' ? (
            <div className="play-status-card" style={{ marginTop: 24 }}>
              <div className="tv-phase-kicker">JOINING ROOM {activeCode}</div>
              <h2>Connecting to the room...</h2>
            </div>
          ) : (
            <form className="join-form-card" onSubmit={handleJoinSubmit}>
              <div>
                <h1 style={{ fontSize: '1.65rem', marginBottom: 4 }}>Join Game</h1>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
                  Scan the TV QR code or enter the 4-letter room code and pick your name.
                </p>
              </div>

              <button
                id="play-scan-qr-btn"
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowScanner(true)}
              >
                Scan TV QR Code with Camera
              </button>

              <div>
                <label className="field-label" htmlFor="play-room-code">
                  Room Code
                </label>
                <input
                  id="play-room-code"
                  className="code-input"
                  style={{ width: '100%' }}
                  type="text"
                  maxLength={4}
                  autoComplete="off"
                  placeholder="ABCD"
                  value={roomCodeInput}
                  onChange={(e) =>
                    setRoomCodeInput(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))
                  }
                />
              </div>

              <div>
                <label className="field-label" htmlFor="play-name-input">
                  Your Name
                </label>
                <input
                  id="play-name-input"
                  className="text-input"
                  type="text"
                  maxLength={18}
                  autoComplete="nickname"
                  placeholder="e.g. Jordan"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                />
              </div>

              <button
                id="play-join-submit-btn"
                type="submit"
                className="btn btn-primary lock-cta-btn"
                disabled={checkingRoom || roomCodeInput.length !== 4 || !nameInput.trim()}
              >
                {checkingRoom ? 'Checking Room...' : 'Join Room'}
              </button>
            </form>
          )}

          <div className="jengames-footer-note">
            <a href="https://jengames.com" target="_blank" rel="noreferrer">
              Jengames.com Exclusive Game
            </a>
          </div>
        </main>

        <HowToPlayModal open={showRules} onClose={() => setShowRules(false)} />
        <QrScannerModal
          open={showScanner}
          onDetected={(code) => {
            setShowScanner(false);
            setRoomCodeInput(code);
            window.history.replaceState({}, '', `/play?code=${code}`);
          }}
          onClose={() => setShowScanner(false)}
        />
      </div>
    );
  }

  // Theme class based on phase (strictly neutral during ROLE_PEEK!)
  const themeClass =
    state.status === 'SPECTATOR'
      ? ''
      : state.phase === 'PERSONAL_ANSWER'
        ? 'theme-blue'
        : state.phase === 'PREDICTION'
          ? 'theme-amber'
          : state.phase === 'ROLE_PEEK'
            ? 'theme-neutral'
            : '';

  const adjustSlider = (delta: number) => {
    if (!state.currentPrompt || state.currentPrompt.kind !== 'SLIDER') return;
    const next = Math.max(
      state.currentPrompt.min,
      Math.min(state.currentPrompt.max, sliderValue + delta)
    );
    setSliderValue(next);
    setSliderTouched(true);
  };

  const wiretapSet = new Set(state.wiretapIntel?.suspects.map((s) => s.id) ?? []);

  return (
    <div className={`play-shell ${themeClass}`}>
      {/* Compact Header */}
      <header className="play-header">
        <div className="play-identity">
          <span className="badge-symbol">{state.badgeIcon}</span>
          <span className="name">{state.displayName}</span>
        </div>

        <div className="play-header-right">
          {remainingSec !== null &&
            state.phase !== 'LOBBY' &&
            state.phase !== 'FINAL_PODIUM_AND_AWARDS' && (
              <span className={`play-timer-chip ${remainingSec <= 5 ? 'urgent' : ''}`}>
                {state.paused ? 'PAUSED' : `${remainingSec}s`}
              </span>
            )}
          <span className="mono" style={{ fontSize: '0.88rem', color: 'var(--brass-500)' }}>
            {state.score} pts
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '5px 9px' }}
            onClick={() => setShowRules(true)}
            aria-label="How to play"
          >
            ?
          </button>
        </div>
      </header>

      {status === 'reconnecting' && (
        <div
          style={{
            background: 'var(--amber-surface)',
            color: '#fcd34d',
            textAlign: 'center',
            padding: '6px 12px',
            fontSize: '0.82rem',
            fontWeight: 600,
          }}
        >
          Reconnecting to room {state.roomCode}...
        </div>
      )}

      {/* SPECTATOR LATE-JOIN QUEUE */}
      {state.status === 'SPECTATOR' && state.phase !== 'LOBBY' && state.phase !== 'FINAL_PODIUM_AND_AWARDS' ? (
        <main className="play-main" style={{ justifyContent: 'center' }}>
          <div className="play-status-card">
            <div className="tv-phase-kicker">JOINING NEXT ROUND</div>
            <h2>You’re in the queue!</h2>
            <p style={{ color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Round {state.roundNumber} is already in progress. Watch the TV screen—you will
              automatically join as an active player as soon as the next round begins!
            </p>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowRules(true)}
            >
              Read How to Play While Waiting
            </button>
          </div>
        </main>
      ) : (
        <>
          <main className="play-main">
            {/* LOBBY */}
            {state.phase === 'LOBBY' && (
              <div className="play-status-card" style={{ marginTop: 18 }}>
                <div className="tv-phase-kicker">CONNECTED · ROOM {state.roomCode}</div>
                <h2>You’re In!</h2>
                <p style={{ color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  Watch the TV screen while everyone else joins. Your phone will automatically light
                  up when Round 1 starts.
                </p>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowRules(true)}
                >
                  New Player? Read How to Play
                </button>
                <div className="jengames-footer-note" style={{ marginTop: 6 }}>
                  <a href="https://jengames.com" target="_blank" rel="noreferrer">
                    Jengames.com Exclusive Game
                  </a>
                </div>
              </div>
            )}

            {/* STEP 1: PERSONAL ANSWER (BLUE THEME) */}
            {state.phase === 'PERSONAL_ANSWER' && state.currentPrompt && (
              <>
                <div className="play-step-banner blue">
                  STEP 1: BE HONEST — What would YOU answer?
                </div>
                <div className="play-prompt-text">{state.currentPrompt.text}</div>

                {state.myPersonalAnswer !== null ? (
                  <div className="play-status-card">
                    <div className="tv-phase-kicker blue">ANSWER LOCKED</div>
                    <div className="mono" style={{ fontSize: '2.4rem', fontWeight: 700 }}>
                      {state.myPersonalAnswerFormatted}
                    </div>
                    <p style={{ color: 'var(--text-secondary)' }}>
                      Waiting for everyone else. Eyes on the TV!
                    </p>
                  </div>
                ) : state.currentPrompt.kind === 'SLIDER' ? (
                  <div className="slider-panel">
                    <div className="slider-readout-row">
                      <button
                        type="button"
                        className="step-btn"
                        aria-label="Decrease by 1"
                        onClick={() => adjustSlider(-1)}
                      >
                        −1
                      </button>
                      <div className={`slider-big-value ${sliderTouched ? '' : 'untouched'}`}>
                        {sliderTouched
                          ? formatScaleValue(sliderValue, state.currentPrompt.format)
                          : '—'}
                      </div>
                      <button
                        type="button"
                        className="step-btn"
                        aria-label="Increase by 1"
                        onClick={() => adjustSlider(1)}
                      >
                        +1
                      </button>
                    </div>

                    <input
                      id="step1-slider"
                      className="range-input"
                      type="range"
                      min={state.currentPrompt.min}
                      max={state.currentPrompt.max}
                      value={sliderValue}
                      onChange={(e) => {
                        setSliderValue(Number(e.target.value));
                        setSliderTouched(true);
                      }}
                      onPointerDown={() => setSliderTouched(true)}
                    />

                    <div className="range-ends">
                      <span>
                        {formatScaleValue(state.currentPrompt.min, state.currentPrompt.format)}
                        {state.currentPrompt.lowLabel ? ` · ${state.currentPrompt.lowLabel}` : ''}
                      </span>
                      <span style={{ textAlign: 'right' }}>
                        {formatScaleValue(state.currentPrompt.max, state.currentPrompt.format)}
                        {state.currentPrompt.highLabel ? ` · ${state.currentPrompt.highLabel}` : ''}
                      </span>
                    </div>

                    {!sliderTouched && (
                      <div className="untouched-hint">
                        Move the slider or tap −1 / +1 to set your honest answer.
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="phone-choice-list">
                    {state.currentPrompt.options.map((opt, idx) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`phone-choice-btn blue ${choiceValue === opt.id ? 'selected' : ''}`}
                        onClick={() => setChoiceValue(opt.id)}
                      >
                        <span className="phone-choice-letter">{CHOICE_LETTERS[idx]}</span>
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            {/* STEP 2: SILENT ROLE PEEK (IDENTICAL NEUTRAL LAYOUT ACROSS ROLES) */}
            {state.phase === 'ROLE_PEEK' && state.secret && (
              <>
                <div className="play-step-banner neutral">
                  SECRET ROLE CHECK · KEEP YOUR SCREEN SHIELDED
                </div>
                <RolePeekCard secret={state.secret} defaultCollapsed />
              </>
            )}

            {/* STEP 3: DEBATE */}
            {state.phase === 'DEBATE' && state.currentPrompt && (
              <>
                <div className="play-step-banner neutral">
                  {state.debateSubPhase === 'HUDDLE'
                    ? 'NEIGHBOR HUDDLE — TALK TO SOMEONE NEXT TO YOU!'
                    : 'DEBATE OUT LOUD — LOOK UP AT THE ROOM!'}
                </div>
                <div className="play-prompt-text">{state.currentPrompt.text}</div>
                {state.myPersonalAnswerFormatted && (
                  <div className="play-reminder-tag">
                    Your honest Step 1 answer: <strong>{state.myPersonalAnswerFormatted}</strong>
                  </div>
                )}
                {state.secret && (
                  <RolePeekCard secret={state.secret} defaultCollapsed compact />
                )}
              </>
            )}

            {/* STEP 4: PREDICTION (AMBER THEME) */}
            {state.phase === 'PREDICTION' && state.currentPrompt && (
              <>
                <div className="play-step-banner amber">
                  STEP 2: GUESS THE ROOM — What did the room originally average?
                </div>
                <div className="play-prompt-text">{state.currentPrompt.text}</div>

                {state.myPersonalAnswerFormatted && (
                  <div className="play-reminder-tag">
                    Your Step 1 answer: <strong>{state.myPersonalAnswerFormatted}</strong>
                  </div>
                )}

                {state.secret?.role === 'RIGGER' && (
                  <div className="play-cover-note">
                    <strong>RIGGER COVER GUESS:</strong> Your guess drops onto TV anonymously for
                    cover—it never affects the room average or heist count.
                  </div>
                )}

                {state.myPrediction !== null ? (
                  <div className="play-status-card">
                    <div className="tv-phase-kicker amber">LOCKED</div>
                    <div className="mono" style={{ fontSize: '2.4rem', fontWeight: 700 }}>
                      {state.myPredictionFormatted}
                    </div>
                    <p style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                      Locked. Look at the TV.
                    </p>
                  </div>
                ) : state.currentPrompt.kind === 'SLIDER' ? (
                  <div className="slider-panel">
                    <div className="slider-readout-row">
                      <button
                        type="button"
                        className="step-btn"
                        aria-label="Decrease by 1"
                        onClick={() => adjustSlider(-1)}
                      >
                        −1
                      </button>
                      <div className="slider-big-value">
                        {formatScaleValue(sliderValue, state.currentPrompt.format)}
                      </div>
                      <button
                        type="button"
                        className="step-btn"
                        aria-label="Increase by 1"
                        onClick={() => adjustSlider(1)}
                      >
                        +1
                      </button>
                    </div>

                    <input
                      id="step2-slider"
                      className="range-input"
                      type="range"
                      min={state.currentPrompt.min}
                      max={state.currentPrompt.max}
                      value={sliderValue}
                      onChange={(e) => {
                        setSliderValue(Number(e.target.value));
                        setSliderTouched(true);
                      }}
                    />

                    <div className="range-ends">
                      <span>{formatScaleValue(state.currentPrompt.min, state.currentPrompt.format)}</span>
                      <span>{formatScaleValue(state.currentPrompt.max, state.currentPrompt.format)}</span>
                    </div>
                  </div>
                ) : (
                  <div className="phone-choice-list">
                    {state.currentPrompt.options.map((opt, idx) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`phone-choice-btn amber ${choiceValue === opt.id ? 'selected' : ''}`}
                        onClick={() => setChoiceValue(opt.id)}
                      >
                        <span className="phone-choice-letter">{CHOICE_LETTERS[idx]}</span>
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            {/* STEP 5: ACCUSATION */}
            {state.phase === 'ACCUSATION' && (
              <>
                <div className="play-step-banner neutral">
                  ACCUSE 1 SUSPECT — WHO WAS RIGGING THE ROOM?
                </div>

                {state.wiretapIntel && (
                  <div className="play-cover-note">
                    <strong>WIRE-TAP INTEL:</strong> Exactly ONE of{' '}
                    {state.wiretapIntel.suspects.map((s) => s.displayName).join(', ')} is a Rigger
                    (marked <strong>TAP</strong> below).
                  </div>
                )}

                {state.secret?.role === 'RIGGER' && (
                  <div className="play-reminder-tag">
                    Submit a decoy vote for cover (never counts toward Busts).
                  </div>
                )}

                <div className="accusation-grid">
                  {state.suspectOptions.map((suspect) => {
                    const selected = state.myAccusationId === suspect.id;
                    return (
                      <button
                        key={suspect.id}
                        type="button"
                        className={`suspect-tile ${selected ? 'selected' : ''} ${
                          wiretapSet.has(suspect.id) ? 'wiretap-flagged' : ''
                        }`}
                        onClick={() => send({ type: 'SUBMIT_ACCUSATION', suspectId: suspect.id })}
                      >
                        <span className="badge-symbol">{suspect.badgeIcon}</span>
                        <span className="suspect-name">{suspect.displayName}</span>
                      </button>
                    );
                  })}
                </div>

                {state.myAccusationId && (
                  <p style={{ textAlign: 'center', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                    Vote recorded—you can switch suspects until time runs out.
                  </p>
                )}
              </>
            )}

            {/* STEP 6 & 7: REVEAL & SCOREBOARD */}
            {(state.phase === 'REVEAL' || state.phase === 'SCOREBOARD') && (
              <>
                {!state.myBreakdown ? (
                  <div className="play-status-card" style={{ marginTop: 18 }}>
                    <div className="tv-phase-kicker">ROUND {state.roundNumber} REVEAL</div>
                    <h2>Eyes on the TV!</h2>
                    <p style={{ color: 'var(--text-secondary)' }}>
                      Watch the 6-beat story reveal unfold. Your personal points breakdown will appear
                      here right after Beat 6.
                    </p>
                  </div>
                ) : (
                  <div className="breakdown-card animate-in">
                    <div className="tv-phase-kicker">
                      ROUND {state.roundNumber} BREAKDOWN · {state.myBreakdown.role}
                      {state.myBreakdown.multiplier > 1 ? ' (2× FINALE)' : ''}
                    </div>
                    {state.revealHeadline && (
                      <p style={{ fontWeight: 700, fontSize: '1.02rem', lineHeight: 1.4 }}>
                        {state.revealHeadline}
                      </p>
                    )}

                    {state.myBreakdown.role === 'CROWD' ? (
                      <>
                        <div className="breakdown-line">
                          <span>Guess Accuracy</span>
                          <span className="mono">+{state.myBreakdown.accuracyPoints}</span>
                        </div>
                        <div className="breakdown-line">
                          <span>
                            Detective Bonus
                            {state.myBreakdown.accusedDisplayName
                              ? ` (${state.myBreakdown.accusedDisplayName})`
                              : ''}
                          </span>
                          <span className="mono">+{state.myBreakdown.detectivePoints}</span>
                        </div>
                        <div className="breakdown-line">
                          <span>Held the Line Bonus</span>
                          <span className="mono">+{state.myBreakdown.heldLinePoints}</span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="breakdown-line">
                          <span>Rigger Heist</span>
                          <span className="mono">+{state.myBreakdown.heistPoints}</span>
                        </div>
                        <div className="breakdown-line">
                          <span>
                            Escape Bonus ({state.myBreakdown.votesReceived} Crowd{' '}
                            {state.myBreakdown.votesReceived === 1 ? 'vote' : 'votes'})
                          </span>
                          <span className="mono">+{state.myBreakdown.escapePoints}</span>
                        </div>
                      </>
                    )}

                    <div className="breakdown-total">
                      <span>Round Total</span>
                      <span className="mono">+{state.myBreakdown.totalPoints}</span>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        color: 'var(--text-secondary)',
                        fontSize: '0.92rem',
                        paddingTop: 6,
                      }}
                    >
                      <span>Current Rank: #{state.rank}</span>
                      <span className="mono">Total Score: {state.score}</span>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* FINAL PODIUM */}
            {state.phase === 'FINAL_PODIUM_AND_AWARDS' && (
              <div className="breakdown-card animate-in">
                <div className="tv-phase-kicker">MATCH COMPLETE</div>
                <h2 style={{ fontSize: '1.75rem' }}>
                  You finished #{state.rank} with {state.score} pts!
                </h2>
                <p style={{ color: 'var(--text-secondary)' }}>
                  Check the TV screen for the full podium and End-of-Game Awards. Stay connected if
                  the host starts a rematch!
                </p>
                {state.awards
                  .filter((a) => a.winners.some((w) => w.playerId === state.playerId))
                  .map((a) => (
                    <div key={a.id} className="rules-example-box">
                      <strong>★ You won {a.title}!</strong> — {a.description}
                    </div>
                  ))}
              </div>
            )}
          </main>

          {/* Sticky 56px Lock Footer for Step 1 & Step 4 */}
          {state.phase === 'PERSONAL_ANSWER' &&
            state.currentPrompt &&
            state.myPersonalAnswer === null && (
              <div className="play-sticky-footer">
                <button
                  id="step1-lock-btn"
                  type="button"
                  className="btn btn-cobalt lock-cta-btn"
                  disabled={
                    state.currentPrompt.kind === 'SLIDER' ? !sliderTouched : choiceValue === null
                  }
                  onClick={() =>
                    send({
                      type: 'SUBMIT_PERSONAL_ANSWER',
                      value: state.currentPrompt!.kind === 'SLIDER' ? sliderValue : choiceValue!,
                    })
                  }
                >
                  {state.currentPrompt.kind === 'SLIDER'
                    ? sliderTouched
                      ? `Lock Honest Answer (${formatScaleValue(sliderValue, state.currentPrompt.format)})`
                      : 'Move Slider to Unlock'
                    : choiceValue
                      ? 'Lock Honest Answer'
                      : 'Pick One Option'}
                </button>
              </div>
            )}

          {state.phase === 'PREDICTION' &&
            state.currentPrompt &&
            state.myPrediction === null && (
              <div className="play-sticky-footer">
                <button
                  id="step2-lock-btn"
                  type="button"
                  className="btn btn-amber lock-cta-btn"
                  disabled={state.currentPrompt.kind === 'CHOICE' && choiceValue === null}
                  onClick={() =>
                    send({
                      type: 'SUBMIT_PREDICTION',
                      value: state.currentPrompt!.kind === 'SLIDER' ? sliderValue : choiceValue!,
                    })
                  }
                >
                  {state.currentPrompt.kind === 'SLIDER'
                    ? `Lock Room Guess (${formatScaleValue(sliderValue, state.currentPrompt.format)})`
                    : choiceValue
                      ? 'Lock Room Guess'
                      : 'Pick One Option'}
                </button>
              </div>
            )}
        </>
      )}

      <HowToPlayModal open={showRules} onClose={() => setShowRules(false)} />
    </div>
  );
};
