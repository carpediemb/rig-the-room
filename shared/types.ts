export type GamePhase =
  | 'LOBBY'
  | 'PERSONAL_ANSWER'
  | 'ROLE_PEEK'
  | 'DEBATE'
  | 'PREDICTION'
  | 'ACCUSATION'
  | 'REVEAL'
  | 'SCOREBOARD'
  | 'FINAL_PODIUM_AND_AWARDS';

export type Role = 'CROWD' | 'RIGGER';

export type ScaleFormat = 'PERCENT' | 'CURRENCY' | 'RATING';

export type MissionDirection = 'HIGH' | 'LOW';

export interface SliderPrompt {
  id: string;
  kind: 'SLIDER';
  text: string;
  min: number;
  max: number;
  format: ScaleFormat;
  lowLabel?: string;
  highLabel?: string;
  isCustom?: boolean;
}

export interface ChoiceOption {
  id: string;
  label: string;
}

export interface ChoicePrompt {
  id: string;
  kind: 'CHOICE';
  text: string;
  options: [ChoiceOption, ChoiceOption, ChoiceOption, ChoiceOption];
  isCustom?: boolean;
}

export type GamePrompt = SliderPrompt | ChoicePrompt;

export interface CallbackPair {
  id: string;
  round1: SliderPrompt;
  /** Must include `{PLAYER}` placeholder which is replaced with an earlier escaped Rigger's name */
  round5Template: string;
}

export interface CustomPromptInput {
  id?: string;
  kind: 'SLIDER' | 'CHOICE';
  text: string;
  format?: ScaleFormat;
  lowLabel?: string;
  highLabel?: string;
  options?: [string, string, string, string];
}

export interface ScalingRules {
  riggerCount: number;
  crowdCount: number;
  bustThreshold: number;
  qualifyingNeeded: number;
  isSmallGroup: boolean;
}

export interface PlayerPublic {
  id: string;
  name: string;
  displayName: string;
  badgeIcon: string;
  connected: boolean;
  status: 'ACTIVE' | 'SPECTATOR';
  score: number;
  lastRoundDelta: number;
  locked: boolean;
}

export interface PartnerRef {
  id: string;
  displayName: string;
  badgeIcon: string;
}

export interface PlayerRoleSecret {
  role: Role;
  partners: PartnerRef[];
  missionSummary: string;
  qualifyingNeeded: number;
  direction?: MissionDirection;
  threshold?: number;
  thresholdFormatted?: string;
  targetOptionId?: string;
  targetOptionLabel?: string;
  bustThreshold: number;
}

export interface RoundPointBreakdown {
  role: Role;
  multiplier: number;
  accuracyPoints: number;
  detectivePoints: number;
  heldLinePoints: number;
  heistPoints: number;
  escapePoints: number;
  totalPoints: number;
  accusedCorrectRigger: boolean;
  accusedDisplayName?: string;
  busted?: boolean;
  escaped?: boolean;
  votesReceived: number;
  guessFormatted?: string;
  personalAnswerFormatted?: string;
}

export interface AnonymousGuessItem {
  dotId: string;
  value: number | string;
  valueFormatted: string;
}

export interface WiretapIntel {
  suspects: PartnerRef[];
}

export interface RevealDot {
  playerId: string;
  displayName: string;
  badgeIcon: string;
  role: Role;
  value: number | string;
  valueFormatted: string;
  isQualifying: boolean;
  accusedPlayerId?: string;
}

export interface RevealCountdownEntry {
  playerId: string;
  displayName: string;
  badgeIcon: string;
  value: number | string;
  valueFormatted: string;
  accusedBustedRiggerName?: string;
}

export interface RevealRiggerOutcome {
  playerId: string;
  displayName: string;
  badgeIcon: string;
  voteCount: number;
  busted: boolean;
  escaped: boolean;
  heistPoints: number;
  escapePoints: number;
  totalRoundPoints: number;
  coverGuessFormatted?: string;
  personalAnswerFormatted?: string;
}

export interface RevealPunchline {
  priority: 1 | 2 | 3 | 4 | 5 | 6;
  tag: string;
  headline: string;
  subline?: string;
}

export interface CallbackComparison {
  round1PromptText: string;
  round1FrozenMean: number;
  round1FrozenMeanFormatted: string;
  round5FrozenMean: number;
  round5FrozenMeanFormatted: string;
  delta: number;
  namedPlayerName: string;
}

export interface RevealSummary {
  roundNumber: number;
  multiplier: number;
  prompt: GamePrompt;
  topSuspect: {
    playerId: string;
    displayName: string;
    badgeIcon: string;
    voteCount: number;
    wasRigger: boolean;
    busted: boolean;
    personalAnswerFormatted: string;
  } | null;
  frozenTruth:
    | {
        kind: 'SLIDER';
        frozenMean: number;
        frozenMeanFormatted: string;
      }
    | {
        kind: 'CHOICE';
        tally: Record<string, number>;
        winningOptionIds: string[];
        winningLabels: string[];
      };
  callbackComparison?: CallbackComparison;
  riggers: RevealRiggerOutcome[];
  mission: {
    summary: string;
    qualifyingNeeded: number;
    qualifyingCount: number;
    missionSucceeded: boolean;
    direction?: MissionDirection;
    threshold?: number;
    thresholdFormatted?: string;
    targetOptionId?: string;
    targetOptionLabel?: string;
  };
  allDots: RevealDot[];
  countdownOrder: RevealCountdownEntry[];
  punchline: RevealPunchline;
  topEarners: {
    playerId: string;
    displayName: string;
    badgeIcon: string;
    role: Role;
    totalRoundPoints: number;
  }[];
  bustThreshold: number;
}

export interface AwardResult {
  id:
    | 'MASTERMIND'
    | 'LIE_DETECTOR'
    | 'PUBLIC_ENEMY'
    | 'ACCOMPLICE'
    | 'GHOST'
    | 'MIND_READER';
  title: string;
  description: string;
  winners: {
    playerId: string;
    displayName: string;
    badgeIcon: string;
    statLabel: string;
  }[];
}

export interface PodiumEntry {
  rank: number;
  playerId: string;
  displayName: string;
  badgeIcon: string;
  score: number;
}

export interface RoomSettings {
  wiretapEnabled: boolean;
  autoReveal: boolean;
}

export interface HostRoomState {
  roleView: 'HOST';
  roomCode: string;
  phase: GamePhase;
  roundNumber: number;
  totalRounds: number;
  phaseEndsAt: number | null;
  paused: boolean;
  remainingMsWhenPaused: number | null;
  serverNow: number;
  settings: RoomSettings;
  players: PlayerPublic[];
  customPrompts: GamePrompt[];
  currentPrompt: GamePrompt | null;
  noticeBanner: string | null;
  /** Debate helpers */
  debateSubPhase: 'HUDDLE' | 'OPEN' | null;
  debateSubPhaseEndsAt: number | null;
  openingTakes: PartnerRef[];
  /** Lock progress during input phases */
  lockedCount: number;
  activeCount: number;
  /** Round 4 Wiretap intel (shown at start of ACCUSATION and pinned during ACCUSATION) */
  wiretapIntel: WiretapIntel | null;
  /** Anonymous guesses shown during ACCUSATION (includes cover guesses, no identities) */
  anonymousGuesses: AnonymousGuessItem[];
  /** Reveal state (ONLY populated during REVEAL and SCOREBOARD) */
  revealBeat: number;
  reveal: RevealSummary | null;
  /** Final podium & awards */
  podium: PodiumEntry[];
  awards: AwardResult[];
  /** Host lobby briefing slide (null if closed, 0..5 if open) */
  briefingSlide: number | null;
}

export interface PlayerRoomState {
  roleView: 'PLAYER';
  roomCode: string;
  playerId: string;
  playerToken: string;
  displayName: string;
  badgeIcon: string;
  status: 'ACTIVE' | 'SPECTATOR';
  score: number;
  rank: number;
  lastRoundDelta: number;
  phase: GamePhase;
  roundNumber: number;
  totalRounds: number;
  phaseEndsAt: number | null;
  paused: boolean;
  remainingMsWhenPaused: number | null;
  serverNow: number;
  currentPrompt: GamePrompt | null;
  noticeBanner: string | null;
  debateSubPhase: 'HUDDLE' | 'OPEN' | null;
  /** Personal locked inputs for reconnect recovery */
  myPersonalAnswer: number | string | null;
  myPersonalAnswerFormatted: string | null;
  myPrediction: number | string | null;
  myPredictionFormatted: string | null;
  myAccusationId: string | null;
  /** Secret role (null during LOBBY / PERSONAL_ANSWER or for SPECTATOR) */
  secret: PlayerRoleSecret | null;
  /** Stable list of active players for accusation grid (excluding self) */
  suspectOptions: PartnerRef[];
  wiretapIntel: WiretapIntel | null;
  /** Only populated once reveal reaches beat 6 or SCOREBOARD */
  revealBeat: number;
  myBreakdown: RoundPointBreakdown | null;
  revealHeadline: string | null;
  podium: PodiumEntry[];
  awards: AwardResult[];
}

export type ClientToServerMessage =
  | { type: 'HOST_CONNECT'; hostToken?: string }
  | { type: 'PLAYER_JOIN'; name: string; token?: string }
  | { type: 'HOST_UPDATE_SETTINGS'; settings: Partial<RoomSettings> }
  | { type: 'HOST_SET_BRIEFING'; slide: number | null }
  | { type: 'HOST_ADD_CUSTOM_PROMPT'; prompt: CustomPromptInput }
  | { type: 'HOST_REMOVE_CUSTOM_PROMPT'; promptId: string }
  | { type: 'HOST_START_GAME' }
  | { type: 'HOST_TOGGLE_PAUSE' }
  | { type: 'HOST_NEXT_STEP' }
  | { type: 'HOST_KICK_PLAYER'; playerId: string }
  | { type: 'HOST_REMATCH' }
  | { type: 'SUBMIT_PERSONAL_ANSWER'; value: number | string }
  | { type: 'SUBMIT_PREDICTION'; value: number | string }
  | { type: 'SUBMIT_ACCUSATION'; suspectId: string }
  | { type: 'PING'; clientTime: number };

export type ServerToClientMessage =
  | { type: 'STATE'; state: HostRoomState | PlayerRoomState; hostToken?: string }
  | { type: 'ERROR'; message: string; code?: string }
  | { type: 'KICKED'; message: string }
  | { type: 'PONG'; clientTime: number; serverTime: number };
