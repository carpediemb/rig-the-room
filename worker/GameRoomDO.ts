import { DurableObject } from 'cloudflare:workers';
import {
  assignRiggers,
  BADGE_ICONS,
  buildPodium,
  computeAwards,
  computeChoiceMission,
  computeSliderMission,
  evaluateRound,
  generateWiretapIntel,
  getScalingRules,
  MIN_PLAYERS,
  PHASE_DURATIONS_MS,
  resolveUniqueDisplayName,
  TOTAL_ROUNDS,
  type PlayerRoundStatRecord,
} from '../shared/engine';
import {
  buildRound5Prompt,
  CALLBACK_PAIRS,
  CLASSIC_SLIDER_PROMPTS,
  formatPromptValue,
  formatScaleValue,
  UNDERDOG_CHOICE_PROMPTS,
} from '../shared/prompts';
import type {
  AnonymousGuessItem,
  AwardResult,
  CallbackComparison,
  CallbackPair,
  ChoicePrompt,
  ClientToServerMessage,
  CustomPromptInput,
  GamePhase,
  GamePrompt,
  HostRoomState,
  MissionDirection,
  PartnerRef,
  PlayerPublic,
  PlayerRoleSecret,
  PlayerRoomState,
  RevealSummary,
  Role,
  RoomSettings,
  RoundPointBreakdown,
  ServerToClientMessage,
  SliderPrompt,
  WiretapIntel,
} from '../shared/types';

interface StoredPlayer {
  id: string;
  token: string;
  name: string;
  displayName: string;
  badgeIcon: string;
  status: 'ACTIVE' | 'SPECTATOR';
  score: number;
  lastRoundDelta: number;
  timesRigger: number;
  joinedAt: number;
}

interface StoredRoundState {
  roundNumber: number;
  prompt: GamePrompt;
  swapCount: number;
  activePlayerIds: string[];
  roles: Record<string, Role>;
  bustThreshold: number;
  initialQualifyingNeeded: number;
  personalAnswers: Record<string, number | string>;
  predictions: Record<string, number | string>;
  accusations: Record<string, string>;
  sliderMission?: {
    frozenMean: number;
    direction: MissionDirection;
    threshold: number;
    missionSummary: string;
  };
  choiceMission?: {
    tally: Record<string, number>;
    winningOptionIds: string[];
    winningLabels: string[];
    targetOptionId: string;
    targetOptionLabel: string;
    missionSummary: string;
  };
  debateSubPhase: 'HUDDLE' | 'OPEN' | null;
  debateSubPhaseEndsAt: number | null;
  openingTakes: PartnerRef[];
  wiretapIntel: WiretapIntel | null;
  anonymousGuesses: AnonymousGuessItem[];
  revealBeat: number;
  reveal: RevealSummary | null;
  breakdowns: Record<string, RoundPointBreakdown>;
}

interface StoredRoom {
  initialized: boolean;
  roomCode: string;
  hostToken: string;
  createdAt: number;
  phase: GamePhase;
  roundNumber: number;
  phaseEndsAt: number | null;
  paused: boolean;
  remainingMsWhenPaused: number | null;
  settings: RoomSettings;
  players: StoredPlayer[];
  customPrompts: GamePrompt[];
  usedPromptIds: string[];
  noticeBanner: string | null;
  briefingSlide: number | null;
  /** Callback state for Round 1 -> Round 5 */
  callbackPairId: string | null;
  round1FrozenMean: number | null;
  round1PromptText: string | null;
  escapedRiggerHistory: string[];
  round5NamedPlayerName: string | null;
  /** Current round data */
  round: StoredRoundState | null;
  /** Match-wide stats for end-of-game awards */
  statRecords: PlayerRoundStatRecord[];
  awards: AwardResult[];
}

interface SocketMeta {
  kind: 'HOST' | 'PLAYER';
  playerId?: string;
}

function randomId(prefix: string): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export class GameRoomDO extends DurableObject {
  private room: StoredRoom | null = null;

  private async loadRoom(): Promise<StoredRoom | null> {
    if (this.room) return this.room;
    const stored = await this.ctx.storage.get<StoredRoom>('room');
    if (stored) {
      this.room = stored;
    }
    return this.room;
  }

  private async saveRoom(): Promise<void> {
    if (this.room) {
      await this.ctx.storage.put('room', this.room);
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // Internal init endpoint called by Worker on POST /api/rooms
    if (url.pathname === '/internal/init' && request.method === 'POST') {
      const existing = await this.loadRoom();
      if (existing && existing.initialized) {
        return Response.json({ conflict: true }, { status: 409 });
      }
      const body = (await request.json()) as { roomCode: string };
      const hostToken = randomId('host');
      this.room = {
        initialized: true,
        roomCode: body.roomCode,
        hostToken,
        createdAt: Date.now(),
        phase: 'LOBBY',
        roundNumber: 0,
        phaseEndsAt: null,
        paused: false,
        remainingMsWhenPaused: null,
        settings: {
          wiretapEnabled: true,
          autoReveal: true,
        },
        players: [],
        customPrompts: [],
        usedPromptIds: [],
        noticeBanner: null,
        briefingSlide: null,
        callbackPairId: null,
        round1FrozenMean: null,
        round1PromptText: null,
        escapedRiggerHistory: [],
        round5NamedPlayerName: null,
        round: null,
        statRecords: [],
        awards: [],
      };
      await this.saveRoom();
      return Response.json({ roomCode: body.roomCode, hostToken });
    }

    // Internal status check called by GET /api/rooms/:code
    if (url.pathname === '/internal/status' && request.method === 'GET') {
      const room = await this.loadRoom();
      if (!room || !room.initialized) {
        return Response.json({ exists: false }, { status: 404 });
      }
      return Response.json({
        exists: true,
        roomCode: room.roomCode,
        phase: room.phase,
        playerCount: room.players.length,
      });
    }

    // WebSocket upgrade endpoint
    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      const room = await this.loadRoom();
      if (!room || !room.initialized) {
        return new Response('Room not found', { status: 404 });
      }

      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);

      this.ctx.acceptWebSocket(server);
      return new Response(null, { status: 101, webSocket: client });
    }

    return new Response('Not Found', { status: 404 });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string') return;
    let parsed: ClientToServerMessage;
    try {
      parsed = JSON.parse(message) as ClientToServerMessage;
    } catch {
      this.send(ws, { type: 'ERROR', message: 'Invalid message payload.' });
      return;
    }

    if (parsed.type === 'PING') {
      this.send(ws, { type: 'PONG', clientTime: parsed.clientTime, serverTime: Date.now() });
      return;
    }

    const room = await this.loadRoom();
    if (!room || !room.initialized) {
      this.send(ws, { type: 'ERROR', message: 'Room not found.', code: 'ROOM_NOT_FOUND' });
      return;
    }

    const meta = this.getSocketMeta(ws);

    switch (parsed.type) {
      case 'HOST_CONNECT': {
        // Allow host connect with valid hostToken OR if no host is currently attached
        const hasOtherHost = this.ctx
          .getWebSockets()
          .some((s) => s !== ws && this.getSocketMeta(s)?.kind === 'HOST');
        if (parsed.hostToken && parsed.hostToken !== room.hostToken && hasOtherHost) {
          this.send(ws, { type: 'ERROR', message: 'Another host screen is already controlling this room.' });
          return;
        }
        ws.serializeAttachment({ kind: 'HOST' } satisfies SocketMeta);
        this.send(ws, {
          type: 'STATE',
          state: this.buildHostState(room),
          hostToken: room.hostToken,
        });
        return;
      }

      case 'PLAYER_JOIN': {
        await this.handlePlayerJoin(ws, room, parsed.name, parsed.token);
        return;
      }

      case 'HOST_UPDATE_SETTINGS': {
        if (meta?.kind !== 'HOST') return;
        room.settings = { ...room.settings, ...parsed.settings };
        await this.saveRoom();
        this.broadcastAll(room);
        return;
      }

      case 'HOST_SET_BRIEFING': {
        if (meta?.kind !== 'HOST') return;
        room.briefingSlide = parsed.slide;
        await this.saveRoom();
        this.broadcastAll(room);
        return;
      }

      case 'HOST_ADD_CUSTOM_PROMPT': {
        if (meta?.kind !== 'HOST') return;
        this.handleAddCustomPrompt(room, parsed.prompt);
        await this.saveRoom();
        this.broadcastAll(room);
        return;
      }

      case 'HOST_REMOVE_CUSTOM_PROMPT': {
        if (meta?.kind !== 'HOST') return;
        room.customPrompts = room.customPrompts.filter((p) => p.id !== parsed.promptId);
        await this.saveRoom();
        this.broadcastAll(room);
        return;
      }

      case 'HOST_START_GAME': {
        if (meta?.kind !== 'HOST') return;
        if (room.phase !== 'LOBBY') return;
        if (room.players.length < MIN_PLAYERS) {
          this.send(ws, {
            type: 'ERROR',
            message: `At least ${MIN_PLAYERS} players are needed to start.`,
          });
          return;
        }
        room.briefingSlide = null;
        await this.startRound(room, 1);
        return;
      }

      case 'HOST_TOGGLE_PAUSE': {
        if (meta?.kind !== 'HOST') return;
        await this.handleTogglePause(room);
        return;
      }

      case 'HOST_NEXT_STEP': {
        if (meta?.kind !== 'HOST') return;
        await this.handleHostNextStep(room);
        return;
      }

      case 'HOST_KICK_PLAYER': {
        if (meta?.kind !== 'HOST') return;
        await this.handleKickPlayer(room, parsed.playerId);
        return;
      }

      case 'HOST_REMATCH': {
        if (meta?.kind !== 'HOST') return;
        await this.handleRematch(room);
        return;
      }

      case 'SUBMIT_PERSONAL_ANSWER': {
        if (meta?.kind !== 'PLAYER' || !meta.playerId) return;
        await this.handlePersonalAnswer(room, meta.playerId, parsed.value);
        return;
      }

      case 'SUBMIT_PREDICTION': {
        if (meta?.kind !== 'PLAYER' || !meta.playerId) return;
        await this.handlePrediction(room, meta.playerId, parsed.value);
        return;
      }

      case 'SUBMIT_ACCUSATION': {
        if (meta?.kind !== 'PLAYER' || !meta.playerId) return;
        await this.handleAccusation(room, meta.playerId, parsed.suspectId);
        return;
      }
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const meta = this.getSocketMeta(ws);
    if (meta?.kind === 'PLAYER') {
      const room = await this.loadRoom();
      if (room) {
        this.broadcastAll(room);
      }
    }
  }

  async webSocketError(_ws: WebSocket): Promise<void> {
    const room = await this.loadRoom();
    if (room) {
      this.broadcastAll(room);
    }
  }

  async alarm(): Promise<void> {
    const room = await this.loadRoom();
    if (!room || !room.initialized || room.paused) return;

    const now = Date.now();

    // Debate Huddle -> Open Room transition (10+ players)
    if (
      room.phase === 'DEBATE' &&
      room.round?.debateSubPhase === 'HUDDLE' &&
      room.round.debateSubPhaseEndsAt !== null &&
      now >= room.round.debateSubPhaseEndsAt - 100
    ) {
      room.round.debateSubPhase = 'OPEN';
      room.round.debateSubPhaseEndsAt = null;
      await this.saveRoom();
      if (room.phaseEndsAt && room.phaseEndsAt > now) {
        await this.ctx.storage.setAlarm(room.phaseEndsAt);
      }
      this.broadcastAll(room);
      return;
    }

    // Advance current phase or reveal beat when timer expires
    if (room.phaseEndsAt !== null && now >= room.phaseEndsAt - 100) {
      await this.advancePhase(room);
    } else if (room.phaseEndsAt !== null) {
      await this.ctx.storage.setAlarm(room.phaseEndsAt);
    }
  }

  private getSocketMeta(ws: WebSocket): SocketMeta | null {
    try {
      return (ws.deserializeAttachment() as SocketMeta | null) ?? null;
    } catch {
      return null;
    }
  }

  private getConnectedPlayerIds(): Set<string> {
    const set = new Set<string>();
    for (const ws of this.ctx.getWebSockets()) {
      const meta = this.getSocketMeta(ws);
      if (meta?.kind === 'PLAYER' && meta.playerId) {
        set.add(meta.playerId);
      }
    }
    return set;
  }

  private send(ws: WebSocket, payload: ServerToClientMessage): void {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Ignore closed socket errors
    }
  }

  private broadcastAll(room: StoredRoom): void {
    const connectedIds = this.getConnectedPlayerIds();
    const hostState = this.buildHostState(room, connectedIds);

    for (const ws of this.ctx.getWebSockets()) {
      const meta = this.getSocketMeta(ws);
      if (!meta) continue;
      if (meta.kind === 'HOST') {
        this.send(ws, { type: 'STATE', state: hostState });
      } else if (meta.kind === 'PLAYER' && meta.playerId) {
        const playerState = this.buildPlayerState(room, meta.playerId);
        if (playerState) {
          this.send(ws, { type: 'STATE', state: playerState });
        }
      }
    }
  }

  private async handlePlayerJoin(
    ws: WebSocket,
    room: StoredRoom,
    rawName: string,
    token?: string
  ): Promise<void> {
    // 1. Check reconnect by token first
    if (token) {
      const existing = room.players.find((p) => p.token === token);
      if (existing) {
        // Close any stale socket for this same player
        for (const other of this.ctx.getWebSockets()) {
          if (other !== ws) {
            const m = this.getSocketMeta(other);
            if (m?.kind === 'PLAYER' && m.playerId === existing.id) {
              try {
                other.close(1000, 'Reconnected in another tab');
              } catch {
                // ignore
              }
            }
          }
        }
        ws.serializeAttachment({ kind: 'PLAYER', playerId: existing.id } satisfies SocketMeta);
        this.broadcastAll(room);
        return;
      }
    }

    // 2. New player registration
    const cleaned = rawName.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      this.send(ws, { type: 'ERROR', message: 'Please enter a display name.' });
      return;
    }

    const existingNames = room.players.map((p) => p.displayName);
    const displayName = resolveUniqueDisplayName(cleaned, existingNames);
    const badgeIcon = BADGE_ICONS[room.players.length % BADGE_ICONS.length];

    const isMidGame = room.phase !== 'LOBBY' && room.phase !== 'FINAL_PODIUM_AND_AWARDS';
    const newPlayer: StoredPlayer = {
      id: randomId('pl'),
      token: randomId('tok'),
      name: cleaned.slice(0, 18),
      displayName,
      badgeIcon,
      status: isMidGame ? 'SPECTATOR' : 'ACTIVE',
      score: 0,
      lastRoundDelta: 0,
      timesRigger: 0,
      joinedAt: Date.now(),
    };

    room.players.push(newPlayer);
    ws.serializeAttachment({ kind: 'PLAYER', playerId: newPlayer.id } satisfies SocketMeta);
    await this.saveRoom();
    this.broadcastAll(room);
  }

  private handleAddCustomPrompt(room: StoredRoom, input: CustomPromptInput): void {
    const text = input.text.trim().slice(0, 180);
    if (!text) return;

    if (input.kind === 'SLIDER') {
      const slider: SliderPrompt = {
        id: randomId('custom_sl'),
        kind: 'SLIDER',
        text,
        min: 0,
        max: 100,
        format: input.format ?? 'PERCENT',
        lowLabel: input.lowLabel?.trim().slice(0, 28) || undefined,
        highLabel: input.highLabel?.trim().slice(0, 28) || undefined,
        isCustom: true,
      };
      room.customPrompts.push(slider);
    } else if (input.kind === 'CHOICE' && input.options && input.options.length === 4) {
      const cleaned = input.options.map((o) => o.trim().slice(0, 60));
      if (cleaned.some((c) => !c)) return;
      const choice: ChoicePrompt = {
        id: randomId('custom_ch'),
        kind: 'CHOICE',
        text,
        options: [
          { id: 'a', label: cleaned[0] },
          { id: 'b', label: cleaned[1] },
          { id: 'c', label: cleaned[2] },
          { id: 'd', label: cleaned[3] },
        ],
        isCustom: true,
      };
      room.customPrompts.push(choice);
    }
  }

  private pickPromptForRound(room: StoredRoom, roundNumber: number): GamePrompt {
    const used = new Set(room.usedPromptIds);

    // Round 1: pick an unused Callback Pair (defaulting to pair 0 on first match)
    if (roundNumber === 1) {
      let pair: CallbackPair | undefined = CALLBACK_PAIRS.find((cp) => !used.has(cp.id));
      if (!pair) {
        // Reset callback pairs if all played
        room.usedPromptIds = room.usedPromptIds.filter(
          (id) => !CALLBACK_PAIRS.some((cp) => cp.id === id)
        );
        pair = CALLBACK_PAIRS[0];
      }
      room.callbackPairId = pair.id;
      room.usedPromptIds.push(pair.id);
      return pair.round1;
    }

    // Round 5: Callback Finale using Round 1's pair + earlier escaped Rigger's name
    if (roundNumber === 5) {
      const pair =
        CALLBACK_PAIRS.find((cp) => cp.id === room.callbackPairId) ?? CALLBACK_PAIRS[0];
      const activePlayers = room.players.filter((p) => p.status === 'ACTIVE');
      const eligibleEscaped = activePlayers.filter((p) =>
        room.escapedRiggerHistory.includes(p.id)
      );
      const chosenPool = eligibleEscaped.length > 0 ? eligibleEscaped : activePlayers;
      const namedPlayer =
        chosenPool[Math.floor(Math.random() * chosenPool.length)] ?? room.players[0];
      room.round5NamedPlayerName = namedPlayer ? namedPlayer.displayName : 'Someone';
      return buildRound5Prompt(pair, room.round5NamedPlayerName);
    }

    // Round 3: Underdog Hijack (4-choice)
    if (roundNumber === 3) {
      return this.pickUnusedChoicePrompt(room);
    }

    // Rounds 2 & 4: Classic Slider (preferring host custom sliders first!)
    const customSliders = room.customPrompts.filter(
      (p): p is SliderPrompt => p.kind === 'SLIDER' && !used.has(p.id)
    );
    if (customSliders.length > 0) {
      const picked = customSliders[0];
      room.usedPromptIds.push(picked.id);
      return picked;
    }

    let pool = CLASSIC_SLIDER_PROMPTS.filter((p) => !used.has(p.id));
    if (pool.length === 0) {
      room.usedPromptIds = room.usedPromptIds.filter(
        (id) => !CLASSIC_SLIDER_PROMPTS.some((p) => p.id === id)
      );
      pool = [...CLASSIC_SLIDER_PROMPTS];
    }
    const picked = pool[Math.floor(Math.random() * pool.length)];
    room.usedPromptIds.push(picked.id);
    return picked;
  }

  private pickUnusedChoicePrompt(room: StoredRoom): ChoicePrompt {
    const used = new Set(room.usedPromptIds);
    const customChoices = room.customPrompts.filter(
      (p): p is ChoicePrompt => p.kind === 'CHOICE' && !used.has(p.id)
    );
    if (customChoices.length > 0) {
      const picked = customChoices[0];
      room.usedPromptIds.push(picked.id);
      return picked;
    }

    let pool = UNDERDOG_CHOICE_PROMPTS.filter((p) => !used.has(p.id));
    if (pool.length === 0) {
      room.usedPromptIds = room.usedPromptIds.filter(
        (id) => !UNDERDOG_CHOICE_PROMPTS.some((p) => p.id === id)
      );
      pool = [...UNDERDOG_CHOICE_PROMPTS];
    }
    const picked = pool[Math.floor(Math.random() * pool.length)];
    room.usedPromptIds.push(picked.id);
    return picked;
  }

  private async startRound(room: StoredRoom, roundNumber: number): Promise<void> {
    // Promote any waiting spectators into ACTIVE players at the start of a new round
    for (const p of room.players) {
      p.status = 'ACTIVE';
      p.lastRoundDelta = 0;
    }

    const activePlayers = room.players.filter((p) => p.status === 'ACTIVE');
    const scaling = getScalingRules(activePlayers.length);
    const prompt = this.pickPromptForRound(room, roundNumber);

    room.roundNumber = roundNumber;
    room.noticeBanner =
      roundNumber === 5
        ? 'CALLBACK FINALE — ALL POINTS ARE DOUBLED (2×)!'
        : roundNumber === 3
          ? 'ROUND 3: UNDERDOG HIJACK — 4 CHOICES!'
          : roundNumber === 4 && room.settings.wiretapEnabled
            ? 'ROUND 4: THE WIRETAP — INTEL DROPS BEFORE VOTING!'
            : null;

    room.round = {
      roundNumber,
      prompt,
      swapCount: 0,
      activePlayerIds: activePlayers.map((p) => p.id),
      roles: {},
      bustThreshold: scaling.bustThreshold,
      initialQualifyingNeeded: scaling.qualifyingNeeded,
      personalAnswers: {},
      predictions: {},
      accusations: {},
      debateSubPhase: null,
      debateSubPhaseEndsAt: null,
      openingTakes: [],
      wiretapIntel: null,
      anonymousGuesses: [],
      revealBeat: 0,
      reveal: null,
      breakdowns: {},
    };

    await this.enterPhase(room, 'PERSONAL_ANSWER', PHASE_DURATIONS_MS.PERSONAL_ANSWER);
  }

  private async enterPhase(
    room: StoredRoom,
    phase: GamePhase,
    durationMs: number | null,
    overrideAlarmAt?: number
  ): Promise<void> {
    const now = Date.now();
    room.phase = phase;
    room.paused = false;
    room.remainingMsWhenPaused = null;
    room.phaseEndsAt = durationMs !== null ? now + durationMs : null;

    await this.saveRoom();

    const nextAlarm = overrideAlarmAt ?? room.phaseEndsAt;
    if (nextAlarm !== null) {
      await this.ctx.storage.setAlarm(nextAlarm);
    } else {
      await this.ctx.storage.deleteAlarm();
    }

    this.broadcastAll(room);
  }

  private async handlePersonalAnswer(
    room: StoredRoom,
    playerId: string,
    value: number | string
  ): Promise<void> {
    if (room.phase !== 'PERSONAL_ANSWER' || !room.round) return;
    if (!room.round.activePlayerIds.includes(playerId)) return;

    const prompt = room.round.prompt;
    if (prompt.kind === 'SLIDER') {
      const num = Math.round(Number(value));
      if (!Number.isFinite(num) || num < prompt.min || num > prompt.max) return;
      room.round.personalAnswers[playerId] = num;
    } else {
      const str = String(value);
      if (!prompt.options.some((o) => o.id === str)) return;
      room.round.personalAnswers[playerId] = str;
    }

    await this.saveRoom();
    this.broadcastAll(room);
    await this.checkEarlyAutoAdvance(room, Object.keys(room.round.personalAnswers).length);
  }

  private async handlePrediction(
    room: StoredRoom,
    playerId: string,
    value: number | string
  ): Promise<void> {
    if (room.phase !== 'PREDICTION' || !room.round) return;
    if (!room.round.activePlayerIds.includes(playerId)) return;

    const prompt = room.round.prompt;
    if (prompt.kind === 'SLIDER') {
      const num = Math.round(Number(value));
      if (!Number.isFinite(num) || num < prompt.min || num > prompt.max) return;
      room.round.predictions[playerId] = num;
    } else {
      const str = String(value);
      if (!prompt.options.some((o) => o.id === str)) return;
      room.round.predictions[playerId] = str;
    }

    await this.saveRoom();
    this.broadcastAll(room);
    await this.checkEarlyAutoAdvance(room, Object.keys(room.round.predictions).length);
  }

  private async handleAccusation(
    room: StoredRoom,
    playerId: string,
    suspectId: string
  ): Promise<void> {
    if (room.phase !== 'ACCUSATION' || !room.round) return;
    if (!room.round.activePlayerIds.includes(playerId)) return;
    if (suspectId === playerId || !room.round.activePlayerIds.includes(suspectId)) return;

    room.round.accusations[playerId] = suspectId;
    await this.saveRoom();
    this.broadcastAll(room);
    await this.checkEarlyAutoAdvance(room, Object.keys(room.round.accusations).length);
  }

  private async checkEarlyAutoAdvance(room: StoredRoom, lockedCount: number): Promise<void> {
    if (!room.round || room.paused) return;
    const totalActive = room.round.activePlayerIds.length;
    if (totalActive > 0 && lockedCount >= totalActive) {
      const fastAdvanceAt = Date.now() + 700;
      if (room.phaseEndsAt === null || room.phaseEndsAt > fastAdvanceAt) {
        room.phaseEndsAt = fastAdvanceAt;
        await this.saveRoom();
        await this.ctx.storage.setAlarm(fastAdvanceAt);
      }
    }
  }

  private async handleTogglePause(room: StoredRoom): Promise<void> {
    if (room.phase === 'LOBBY' || room.phase === 'FINAL_PODIUM_AND_AWARDS') return;
    const now = Date.now();

    if (!room.paused) {
      room.paused = true;
      room.remainingMsWhenPaused =
        room.phaseEndsAt !== null ? Math.max(1_000, room.phaseEndsAt - now) : null;
      room.phaseEndsAt = null;
      await this.ctx.storage.deleteAlarm();
    } else {
      room.paused = false;
      if (room.remainingMsWhenPaused !== null) {
        room.phaseEndsAt = now + room.remainingMsWhenPaused;
        room.remainingMsWhenPaused = null;
        // Adjust debate huddle timer if still in huddle
        if (room.phase === 'DEBATE' && room.round?.debateSubPhase === 'HUDDLE') {
          const totalLeft = room.phaseEndsAt - now;
          const huddleLeft = Math.max(1_000, totalLeft - 30_000);
          room.round.debateSubPhaseEndsAt = now + huddleLeft;
          await this.ctx.storage.setAlarm(room.round.debateSubPhaseEndsAt);
        } else {
          await this.ctx.storage.setAlarm(room.phaseEndsAt);
        }
      }
    }

    await this.saveRoom();
    this.broadcastAll(room);
  }

  private async handleHostNextStep(room: StoredRoom): Promise<void> {
    if (room.phase === 'LOBBY' || room.phase === 'FINAL_PODIUM_AND_AWARDS') return;
    await this.advancePhase(room);
  }

  private async advancePhase(room: StoredRoom): Promise<void> {
    const round = room.round;
    if (!round) return;

    switch (room.phase) {
      case 'PERSONAL_ANSWER': {
        const activePlayers = room.players.filter((p) => round.activePlayerIds.includes(p.id));
        const scaling = getScalingRules(activePlayers.length);
        round.bustThreshold = scaling.bustThreshold;
        round.initialQualifyingNeeded = scaling.qualifyingNeeded;

        // Compute frozen truth & mission BEFORE dealing roles
        if (round.prompt.kind === 'SLIDER') {
          const answers = round.activePlayerIds
            .map((id) => round.personalAnswers[id])
            .filter((v): v is number => typeof v === 'number');

          const mission = computeSliderMission(
            answers,
            round.prompt,
            round.initialQualifyingNeeded
          );
          round.sliderMission = {
            frozenMean: mission.frozenMean,
            direction: mission.direction,
            threshold: mission.threshold,
            missionSummary: mission.missionSummary,
          };

          if (round.roundNumber === 1) {
            room.round1FrozenMean = mission.frozenMean;
            room.round1PromptText = round.prompt.text;
          }
        } else {
          const answers = round.activePlayerIds
            .map((id) => round.personalAnswers[id])
            .filter((v): v is string => typeof v === 'string');

          const mission = computeChoiceMission(
            answers,
            round.prompt,
            round.initialQualifyingNeeded,
            Math.random,
            round.swapCount >= 2
          );

          if (mission.needsBackupSwap) {
            round.prompt = this.pickUnusedChoicePrompt(room);
            round.swapCount += 1;
            round.personalAnswers = {};
            room.noticeBanner =
              'Unanimous or 4-way tie! Swapping to a backup question—answer honestly again.';
            await this.enterPhase(room, 'PERSONAL_ANSWER', PHASE_DURATIONS_MS.PERSONAL_ANSWER);
            return;
          }

          round.choiceMission = {
            tally: mission.tally,
            winningOptionIds: mission.winningOptionIds,
            winningLabels: mission.winningLabels,
            targetOptionId: mission.targetOptionId,
            targetOptionLabel: mission.targetOptionLabel,
            missionSummary: mission.missionSummary,
          };
        }

        // Deal secret roles via weighted rotation without replacement
        const riggerSet = assignRiggers(
          activePlayers.map((p) => ({ id: p.id, timesRigger: p.timesRigger })),
          scaling.riggerCount
        );
        for (const p of activePlayers) {
          const role: Role = riggerSet.has(p.id) ? 'RIGGER' : 'CROWD';
          round.roles[p.id] = role;
          if (role === 'RIGGER') {
            p.timesRigger += 1;
          }
        }

        room.noticeBanner = null;
        await this.enterPhase(room, 'ROLE_PEEK', PHASE_DURATIONS_MS.ROLE_PEEK);
        return;
      }

      case 'ROLE_PEEK': {
        const activePlayers = room.players.filter((p) => round.activePlayerIds.includes(p.id));
        const now = Date.now();
        if (activePlayers.length >= 10) {
          round.debateSubPhase = 'HUDDLE';
          round.debateSubPhaseEndsAt = now + PHASE_DURATIONS_MS.DEBATE_HUDDLE;
          round.openingTakes = [];
          await this.enterPhase(
            room,
            'DEBATE',
            PHASE_DURATIONS_MS.DEBATE_LARGE,
            round.debateSubPhaseEndsAt
          );
        } else {
          round.debateSubPhase = 'OPEN';
          round.debateSubPhaseEndsAt = null;
          const shuffled = shuffleArray(activePlayers);
          round.openingTakes = shuffled.slice(0, 2).map((p) => ({
            id: p.id,
            displayName: p.displayName,
            badgeIcon: p.badgeIcon,
          }));
          await this.enterPhase(room, 'DEBATE', PHASE_DURATIONS_MS.DEBATE_SMALL);
        }
        return;
      }

      case 'DEBATE': {
        round.debateSubPhase = null;
        round.debateSubPhaseEndsAt = null;
        await this.enterPhase(room, 'PREDICTION', PHASE_DURATIONS_MS.PREDICTION);
        return;
      }

      case 'PREDICTION': {
        // Prepare anonymous guesses (all locked predictions including Rigger cover guesses, shuffled, ZERO identities)
        const rawGuesses = round.activePlayerIds
          .filter((id) => round.predictions[id] !== undefined)
          .map((id, idx) => {
            const val = round.predictions[id];
            return {
              dotId: `d_${round.roundNumber}_${idx}`,
              value: val,
              valueFormatted: formatPromptValue(round.prompt, val),
            };
          });
        round.anonymousGuesses = shuffleArray(rawGuesses);

        // Round 4 Wiretap Intel (if enabled)
        if (round.roundNumber === 4 && room.settings.wiretapEnabled) {
          const activePlayers = room.players
            .filter((p) => round.activePlayerIds.includes(p.id))
            .map((p) => ({
              id: p.id,
              displayName: p.displayName,
              badgeIcon: p.badgeIcon,
              role: round.roles[p.id] ?? 'CROWD',
            }));
          round.wiretapIntel = generateWiretapIntel(activePlayers);
        } else {
          round.wiretapIntel = null;
        }

        await this.enterPhase(room, 'ACCUSATION', PHASE_DURATIONS_MS.ACCUSATION);
        return;
      }

      case 'ACCUSATION': {
        const activePlayers = room.players.filter((p) => round.activePlayerIds.includes(p.id));

        let callbackComparison: CallbackComparison | undefined;
        if (
          round.roundNumber === 5 &&
          round.prompt.kind === 'SLIDER' &&
          round.sliderMission &&
          room.round1FrozenMean !== null &&
          room.round1PromptText
        ) {
          callbackComparison = {
            round1PromptText: room.round1PromptText,
            round1FrozenMean: room.round1FrozenMean,
            round1FrozenMeanFormatted: formatScaleValue(room.round1FrozenMean, round.prompt.format),
            round5FrozenMean: round.sliderMission.frozenMean,
            round5FrozenMeanFormatted: formatScaleValue(
              round.sliderMission.frozenMean,
              round.prompt.format
            ),
            delta: round.sliderMission.frozenMean - room.round1FrozenMean,
            namedPlayerName: room.round5NamedPlayerName ?? 'Someone',
          };
        }

        const evalResult = evaluateRound({
          roundNumber: round.roundNumber,
          prompt: round.prompt,
          players: activePlayers.map((p) => ({
            id: p.id,
            displayName: p.displayName,
            badgeIcon: p.badgeIcon,
            role: round.roles[p.id] ?? 'CROWD',
            personalAnswer: round.personalAnswers[p.id],
            prediction: round.predictions[p.id],
            accusationId: round.accusations[p.id],
          })),
          bustThreshold: round.bustThreshold,
          initialQualifyingNeeded: round.initialQualifyingNeeded,
          sliderMission: round.sliderMission,
          choiceMission: round.choiceMission,
          callbackComparison,
        });

        round.reveal = evalResult.reveal;
        round.breakdowns = evalResult.breakdowns;
        round.revealBeat = 1;

        // Apply scores & record match-wide stats
        for (const p of activePlayers) {
          const delta = evalResult.breakdowns[p.id]?.totalPoints ?? 0;
          p.score += delta;
          p.lastRoundDelta = delta;
        }

        room.statRecords.push(...evalResult.statRecords);
        for (const rId of evalResult.escapedRiggerIds) {
          if (!room.escapedRiggerHistory.includes(rId)) {
            room.escapedRiggerHistory.push(rId);
          }
        }

        const beatDuration = room.settings.autoReveal ? PHASE_DURATIONS_MS.REVEAL_BEAT : null;
        await this.enterPhase(room, 'REVEAL', beatDuration);
        return;
      }

      case 'REVEAL': {
        if (round.revealBeat < 6) {
          round.revealBeat += 1;
          const beatDuration = room.settings.autoReveal
            ? round.revealBeat === 4
              ? Math.max(4_500, (round.reveal?.countdownOrder.length ?? 0) * 900 + 2_200)
              : round.revealBeat === 6
                ? 5_500
                : PHASE_DURATIONS_MS.REVEAL_BEAT
            : null;
          await this.enterPhase(room, 'REVEAL', beatDuration);
        } else {
          await this.enterPhase(room, 'SCOREBOARD', PHASE_DURATIONS_MS.SCOREBOARD);
        }
        return;
      }

      case 'SCOREBOARD': {
        if (round.roundNumber < TOTAL_ROUNDS) {
          await this.startRound(room, round.roundNumber + 1);
        } else {
          room.awards = computeAwards(
            room.players.map((p) => ({
              id: p.id,
              displayName: p.displayName,
              badgeIcon: p.badgeIcon,
            })),
            room.statRecords
          );
          room.noticeBanner = null;
          await this.enterPhase(room, 'FINAL_PODIUM_AND_AWARDS', null);
        }
        return;
      }
    }
  }

  private async handleKickPlayer(room: StoredRoom, playerId: string): Promise<void> {
    const idx = room.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return;

    room.players.splice(idx, 1);

    if (room.round) {
      room.round.activePlayerIds = room.round.activePlayerIds.filter((id) => id !== playerId);
      delete room.round.personalAnswers[playerId];
      delete room.round.predictions[playerId];
      delete room.round.accusations[playerId];
    }

    // Notify and disconnect kicked player's socket
    for (const ws of this.ctx.getWebSockets()) {
      const m = this.getSocketMeta(ws);
      if (m?.kind === 'PLAYER' && m.playerId === playerId) {
        this.send(ws, { type: 'KICKED', message: 'You were removed from the room by the host.' });
        try {
          ws.close(1000, 'Kicked by host');
        } catch {
          // ignore
        }
      }
    }

    // If active game drops below 3 players, safely return to LOBBY
    if (
      room.phase !== 'LOBBY' &&
      room.phase !== 'FINAL_PODIUM_AND_AWARDS' &&
      room.round &&
      room.round.activePlayerIds.length < 3
    ) {
      room.phase = 'LOBBY';
      room.roundNumber = 0;
      room.round = null;
      room.phaseEndsAt = null;
      room.paused = false;
      room.noticeBanner = 'Too few players remaining — returned to lobby.';
      await this.ctx.storage.deleteAlarm();
    } else if (room.round) {
      // Check if kicking an AFK player satisfies 100% lock auto-advance
      if (room.phase === 'PERSONAL_ANSWER') {
        await this.checkEarlyAutoAdvance(room, Object.keys(room.round.personalAnswers).length);
      } else if (room.phase === 'PREDICTION') {
        await this.checkEarlyAutoAdvance(room, Object.keys(room.round.predictions).length);
      } else if (room.phase === 'ACCUSATION') {
        await this.checkEarlyAutoAdvance(room, Object.keys(room.round.accusations).length);
      }
    }

    await this.saveRoom();
    this.broadcastAll(room);
  }

  private async handleRematch(room: StoredRoom): Promise<void> {
    // Clear all roles, weights, scores, awards, and callback data (preserve connected players & unused prompt rotation)
    for (const p of room.players) {
      p.score = 0;
      p.lastRoundDelta = 0;
      p.timesRigger = 0;
      p.status = 'ACTIVE';
    }
    room.phase = 'LOBBY';
    room.roundNumber = 0;
    room.phaseEndsAt = null;
    room.paused = false;
    room.remainingMsWhenPaused = null;
    room.noticeBanner = null;
    room.briefingSlide = null;
    room.callbackPairId = null;
    room.round1FrozenMean = null;
    room.round1PromptText = null;
    room.escapedRiggerHistory = [];
    room.round5NamedPlayerName = null;
    room.round = null;
    room.statRecords = [];
    room.awards = [];

    await this.ctx.storage.deleteAlarm();
    await this.saveRoom();
    this.broadcastAll(room);
  }

  private buildPublicPlayers(room: StoredRoom, connectedIds: Set<string>): PlayerPublic[] {
    const round = room.round;
    return room.players.map((p) => {
      let locked = false;
      if (round && round.activePlayerIds.includes(p.id)) {
        if (room.phase === 'PERSONAL_ANSWER') locked = p.id in round.personalAnswers;
        else if (room.phase === 'PREDICTION') locked = p.id in round.predictions;
        else if (room.phase === 'ACCUSATION') locked = p.id in round.accusations;
      }
      return {
        id: p.id,
        name: p.name,
        displayName: p.displayName,
        badgeIcon: p.badgeIcon,
        connected: connectedIds.has(p.id),
        status: p.status,
        score: p.score,
        lastRoundDelta: p.lastRoundDelta,
        locked,
      };
    });
  }

  private buildHostState(room: StoredRoom, connectedIds = this.getConnectedPlayerIds()): HostRoomState {
    const players = this.buildPublicPlayers(room, connectedIds);
    const round = room.round;
    const activeCount = round ? round.activePlayerIds.length : players.length;

    let lockedCount = 0;
    if (round) {
      if (room.phase === 'PERSONAL_ANSWER') lockedCount = Object.keys(round.personalAnswers).length;
      else if (room.phase === 'PREDICTION') lockedCount = Object.keys(round.predictions).length;
      else if (room.phase === 'ACCUSATION') lockedCount = Object.keys(round.accusations).length;
    }

    const canReveal = room.phase === 'REVEAL' || room.phase === 'SCOREBOARD';
    const podium = buildPodium(room.players);

    return {
      roleView: 'HOST',
      roomCode: room.roomCode,
      phase: room.phase,
      roundNumber: room.roundNumber,
      totalRounds: TOTAL_ROUNDS,
      phaseEndsAt: room.phaseEndsAt,
      paused: room.paused,
      remainingMsWhenPaused: room.remainingMsWhenPaused,
      serverNow: Date.now(),
      settings: room.settings,
      players,
      customPrompts: room.customPrompts,
      currentPrompt: round?.prompt ?? null,
      noticeBanner: room.noticeBanner,
      debateSubPhase: room.phase === 'DEBATE' ? round?.debateSubPhase ?? null : null,
      debateSubPhaseEndsAt: room.phase === 'DEBATE' ? round?.debateSubPhaseEndsAt ?? null : null,
      openingTakes: room.phase === 'DEBATE' ? round?.openingTakes ?? [] : [],
      lockedCount,
      activeCount,
      wiretapIntel: room.phase === 'ACCUSATION' ? round?.wiretapIntel ?? null : null,
      anonymousGuesses: room.phase === 'ACCUSATION' ? round?.anonymousGuesses ?? [] : [],
      revealBeat: canReveal ? round?.revealBeat ?? 0 : 0,
      reveal: canReveal ? round?.reveal ?? null : null,
      podium,
      awards: room.phase === 'FINAL_PODIUM_AND_AWARDS' ? room.awards : [],
      briefingSlide: room.phase === 'LOBBY' ? room.briefingSlide : null,
    };
  }

  private buildPlayerState(room: StoredRoom, playerId: string): PlayerRoomState | null {
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return null;

    const podium = buildPodium(room.players);
    const rank = podium.find((e) => e.playerId === playerId)?.rank ?? 1;
    const round = room.round;
    const isActiveInRound = Boolean(round && round.activePlayerIds.includes(playerId));

    // Secret role info (NEVER sent during LOBBY or PERSONAL_ANSWER or to spectators)
    let secret: PlayerRoleSecret | null = null;
    if (
      round &&
      isActiveInRound &&
      room.phase !== 'LOBBY' &&
      room.phase !== 'PERSONAL_ANSWER' &&
      room.phase !== 'FINAL_PODIUM_AND_AWARDS'
    ) {
      const role = round.roles[playerId] ?? 'CROWD';
      if (role === 'RIGGER') {
        const partners: PartnerRef[] = room.players
          .filter(
            (p) =>
              p.id !== playerId &&
              round.activePlayerIds.includes(p.id) &&
              round.roles[p.id] === 'RIGGER'
          )
          .map((p) => ({ id: p.id, displayName: p.displayName, badgeIcon: p.badgeIcon }));

        const missionSummary =
          round.prompt.kind === 'SLIDER'
            ? round.sliderMission?.missionSummary ?? ''
            : round.choiceMission?.missionSummary ?? '';

        secret = {
          role: 'RIGGER',
          partners,
          missionSummary,
          qualifyingNeeded: round.initialQualifyingNeeded,
          direction: round.sliderMission?.direction,
          threshold: round.sliderMission?.threshold,
          thresholdFormatted:
            round.prompt.kind === 'SLIDER' && round.sliderMission
              ? formatScaleValue(round.sliderMission.threshold, round.prompt.format)
              : undefined,
          targetOptionId: round.choiceMission?.targetOptionId,
          targetOptionLabel: round.choiceMission?.targetOptionLabel,
          bustThreshold: round.bustThreshold,
        };
      } else {
        secret = {
          role: 'CROWD',
          partners: [],
          missionSummary:
            round.prompt.kind === 'SLIDER'
              ? 'Guess the room’s honest Step 1 average and spot who is bluffing.'
              : 'Predict which choice won Step 1 and spot who is pushing the underdog.',
          qualifyingNeeded: round.initialQualifyingNeeded,
          bustThreshold: round.bustThreshold,
        };
      }
    }

    // Stable suspect list (alphabetical/join-stable excluding self)
    const suspectOptions: PartnerRef[] =
      round && isActiveInRound
        ? room.players
            .filter((p) => p.id !== playerId && round.activePlayerIds.includes(p.id))
            .sort((a, b) => a.displayName.localeCompare(b.displayName))
            .map((p) => ({ id: p.id, displayName: p.displayName, badgeIcon: p.badgeIcon }))
        : [];

    const myPersonalAnswer =
      round && playerId in round.personalAnswers ? round.personalAnswers[playerId] : null;
    const myPrediction =
      round && playerId in round.predictions ? round.predictions[playerId] : null;
    const myAccusationId =
      round && playerId in round.accusations ? round.accusations[playerId] : null;

    const showBreakdown =
      (room.phase === 'REVEAL' && (round?.revealBeat ?? 0) >= 6) || room.phase === 'SCOREBOARD';

    return {
      roleView: 'PLAYER',
      roomCode: room.roomCode,
      playerId: player.id,
      playerToken: player.token,
      displayName: player.displayName,
      badgeIcon: player.badgeIcon,
      status: player.status,
      score: player.score,
      rank,
      lastRoundDelta: player.lastRoundDelta,
      phase: room.phase,
      roundNumber: room.roundNumber,
      totalRounds: TOTAL_ROUNDS,
      phaseEndsAt: room.phaseEndsAt,
      paused: room.paused,
      remainingMsWhenPaused: room.remainingMsWhenPaused,
      serverNow: Date.now(),
      currentPrompt: round?.prompt ?? null,
      noticeBanner: room.noticeBanner,
      debateSubPhase: room.phase === 'DEBATE' ? round?.debateSubPhase ?? null : null,
      myPersonalAnswer,
      myPersonalAnswerFormatted:
        round && myPersonalAnswer !== null
          ? formatPromptValue(round.prompt, myPersonalAnswer)
          : null,
      myPrediction,
      myPredictionFormatted:
        round && myPrediction !== null ? formatPromptValue(round.prompt, myPrediction) : null,
      myAccusationId,
      secret,
      suspectOptions,
      wiretapIntel: room.phase === 'ACCUSATION' ? round?.wiretapIntel ?? null : null,
      revealBeat:
        room.phase === 'REVEAL' || room.phase === 'SCOREBOARD' ? round?.revealBeat ?? 0 : 0,
      myBreakdown: showBreakdown ? round?.breakdowns[playerId] ?? null : null,
      revealHeadline: showBreakdown ? round?.reveal?.punchline.headline ?? null : null,
      podium,
      awards: room.phase === 'FINAL_PODIUM_AND_AWARDS' ? room.awards : [],
    };
  }
}
