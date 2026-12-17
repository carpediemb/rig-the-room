import { formatPromptValue, formatScaleValue } from './prompts';
import type {
  AwardResult,
  CallbackComparison,
  ChoicePrompt,
  GamePrompt,
  MissionDirection,
  PartnerRef,
  PodiumEntry,
  RevealCountdownEntry,
  RevealDot,
  RevealPunchline,
  RevealRiggerOutcome,
  RevealSummary,
  Role,
  RoundPointBreakdown,
  ScalingRules,
  SliderPrompt,
  WiretapIntel,
} from './types';

export const BADGE_ICONS = [
  '◆',
  '▲',
  '●',
  '■',
  '★',
  '✦',
  '⬟',
  '⬢',
  '❖',
  '◈',
  '◉',
  '✚',
  '⬣',
  '⯁',
  '✧',
  '◩',
  '◪',
  '◓',
  '◔',
  '⬡',
];

export const PHASE_DURATIONS_MS = {
  PERSONAL_ANSWER: 15_000,
  ROLE_PEEK: 8_000,
  DEBATE_LARGE: 40_000, // 10s Neighbor Huddle + 30s Open Room (10+ players)
  DEBATE_HUDDLE: 10_000,
  DEBATE_SMALL: 35_000, // <10 players with 2 Opening Takes
  PREDICTION: 12_000,
  ACCUSATION: 25_000,
  REVEAL_BEAT: 3_500, // 6 beats (~21s total auto-advance, host-overridable)
  SCOREBOARD: 8_000,
} as const;

export const MIN_PLAYERS = 4;
export const TOTAL_ROUNDS = 5;

export function roundHalfUp(n: number): number {
  return Math.floor(n + 0.5);
}

/**
 * Group scaling rules.
 * 8-20+ matches the specification table verbatim.
 * 4-7 provides Small-Group Mode with balanced scaled thresholds.
 */
export function getScalingRules(activePlayerCount: number): ScalingRules {
  const count = Math.max(MIN_PLAYERS, activePlayerCount);

  if (count <= 5) {
    const riggerCount = 1;
    const crowdCount = count - riggerCount;
    return {
      riggerCount,
      crowdCount,
      bustThreshold: 2,
      qualifyingNeeded: 2,
      isSmallGroup: true,
    };
  }

  if (count <= 7) {
    const riggerCount = 2;
    const crowdCount = count - riggerCount;
    return {
      riggerCount,
      crowdCount,
      bustThreshold: 2,
      qualifyingNeeded: 2,
      isSmallGroup: true,
    };
  }

  if (count <= 9) {
    const riggerCount = 2;
    return {
      riggerCount,
      crowdCount: count - riggerCount,
      bustThreshold: 3,
      qualifyingNeeded: 3,
      isSmallGroup: false,
    };
  }

  if (count <= 11) {
    const riggerCount = 2;
    return {
      riggerCount,
      crowdCount: count - riggerCount,
      bustThreshold: 3,
      qualifyingNeeded: 4,
      isSmallGroup: false,
    };
  }

  if (count <= 14) {
    const riggerCount = 3;
    const crowdCount = count - riggerCount;
    return {
      riggerCount,
      crowdCount,
      bustThreshold: 3,
      qualifyingNeeded: Math.round(0.42 * crowdCount),
      isSmallGroup: false,
    };
  }

  if (count <= 16) {
    const riggerCount = 3;
    const crowdCount = count - riggerCount;
    return {
      riggerCount,
      crowdCount,
      bustThreshold: 4,
      qualifyingNeeded: Math.round(0.42 * crowdCount),
      isSmallGroup: false,
    };
  }

  const riggerCount = 4;
  const crowdCount = count - riggerCount;
  return {
    riggerCount,
    crowdCount,
    bustThreshold: 4,
    qualifyingNeeded: Math.round(0.42 * crowdCount),
    isSmallGroup: false,
  };
}

/**
 * Recalculates qualifyingNeeded if any Crowd players went AFK during Step 4.
 * When all Crowd players submit guesses, preserves the exact scaling table value.
 */
export function resolveQualifyingNeeded(
  initialQualifyingNeeded: number,
  totalCrowdCount: number,
  validCrowdGuessCount: number
): number {
  if (validCrowdGuessCount >= totalCrowdCount) {
    return initialQualifyingNeeded;
  }
  if (validCrowdGuessCount <= 0) {
    return 1;
  }
  const scaled = Math.round(0.42 * validCrowdGuessCount);
  return Math.max(1, Math.min(initialQualifyingNeeded, validCrowdGuessCount, Math.max(1, scaled)));
}

/**
 * Weighted role rotation without replacement.
 * - Weight 5 if player has never been a Rigger this match.
 * - Weight 1 if player has already been a Rigger this match.
 * - Never depends on score or leaderboard position.
 */
export function assignRiggers(
  players: { id: string; timesRigger: number }[],
  riggerCount: number,
  rng: () => number = Math.random
): Set<string> {
  const pool = players.map((p) => ({
    id: p.id,
    weight: p.timesRigger === 0 ? 5 : 1,
  }));
  const chosen = new Set<string>();
  const target = Math.min(riggerCount, pool.length);

  for (let i = 0; i < target; i++) {
    const totalWeight = pool.reduce((sum, item) => sum + item.weight, 0);
    let roll = rng() * totalWeight;
    let pickedIndex = pool.length - 1;

    for (let j = 0; j < pool.length; j++) {
      roll -= pool[j].weight;
      if (roll < 0) {
        pickedIndex = j;
        break;
      }
    }

    chosen.add(pool[pickedIndex].id);
    pool.splice(pickedIndex, 1);
  }

  return chosen;
}

export interface SliderMissionResult {
  kind: 'SLIDER';
  frozenMean: number;
  frozenMeanFormatted: string;
  stdDev: number;
  shift: number;
  direction: MissionDirection;
  threshold: number;
  thresholdFormatted: string;
  missionSummary: string;
}

export function computeSliderMission(
  personalAnswers: number[],
  prompt: SliderPrompt,
  qualifyingNeeded: number,
  rng: () => number = Math.random
): SliderMissionResult {
  const valid = personalAnswers.filter((n) => Number.isFinite(n));
  const rawMean =
    valid.length > 0
      ? valid.reduce((sum, val) => sum + val, 0) / valid.length
      : (prompt.min + prompt.max) / 2;

  const frozenMean = Math.min(prompt.max, Math.max(prompt.min, roundHalfUp(rawMean)));
  const variance =
    valid.length > 0
      ? valid.reduce((sum, val) => sum + (val - rawMean) ** 2, 0) / valid.length
      : 0;
  const stdDev = Math.sqrt(variance);
  const shift = Math.min(25, Math.max(15, Math.round(0.75 * stdDev)));

  const canGoHigh = frozenMean + shift <= prompt.max;
  const canGoLow = frozenMean - shift >= prompt.min;

  let direction: MissionDirection;
  if (canGoHigh && canGoLow) {
    direction = rng() < 0.5 ? 'HIGH' : 'LOW';
  } else if (canGoHigh) {
    direction = 'HIGH';
  } else {
    direction = 'LOW';
  }

  const threshold = direction === 'HIGH' ? frozenMean + shift : frozenMean - shift;
  const thresholdFormatted = formatScaleValue(threshold, prompt.format);
  const frozenMeanFormatted = formatScaleValue(frozenMean, prompt.format);
  const noun = qualifyingNeeded === 1 ? 'Crowd player' : 'Crowd players';
  const dirPhrase = direction === 'HIGH' ? 'or more' : 'or less';

  return {
    kind: 'SLIDER',
    frozenMean,
    frozenMeanFormatted,
    stdDev,
    shift,
    direction,
    threshold,
    thresholdFormatted,
    missionSummary: `Get ${qualifyingNeeded} ${noun} to guess ${thresholdFormatted} ${dirPhrase}.`,
  };
}

export type ChoiceMissionResult =
  | {
      kind: 'CHOICE';
      needsBackupSwap: true;
      tally: Record<string, number>;
    }
  | {
      kind: 'CHOICE';
      needsBackupSwap: false;
      tally: Record<string, number>;
      winningOptionIds: string[];
      winningLabels: string[];
      targetOptionId: string;
      targetOptionLabel: string;
      missionSummary: string;
    };

export function computeChoiceMission(
  personalAnswers: string[],
  prompt: ChoicePrompt,
  qualifyingNeeded: number,
  rng: () => number = Math.random,
  allowFallbackIfUnanimous = false
): ChoiceMissionResult {
  const tally: Record<string, number> = {};
  for (const opt of prompt.options) {
    tally[opt.id] = 0;
  }

  for (const ans of personalAnswers) {
    if (ans in tally) {
      tally[ans] += 1;
    }
  }

  const counts = prompt.options.map((o) => ({ option: o, count: tally[o.id] }));
  const maxVotes = Math.max(...counts.map((c) => c.count));

  if (maxVotes === 0) {
    if (!allowFallbackIfUnanimous) {
      return { kind: 'CHOICE', needsBackupSwap: true, tally };
    }
    const fallbackWinner = prompt.options[0];
    const fallbackTarget = prompt.options[1];
    const noun = qualifyingNeeded === 1 ? 'Crowd player' : 'Crowd players';
    return {
      kind: 'CHOICE',
      needsBackupSwap: false,
      tally,
      winningOptionIds: [fallbackWinner.id],
      winningLabels: [fallbackWinner.label],
      targetOptionId: fallbackTarget.id,
      targetOptionLabel: fallbackTarget.label,
      missionSummary: `Get ${qualifyingNeeded} ${noun} to guess "${fallbackTarget.label}" as the room's #1.`,
    };
  }

  const winners = counts.filter((c) => c.count === maxVotes);
  const nonWinnersWithVotes = counts.filter((c) => c.count < maxVotes && c.count >= 1);

  if (nonWinnersWithVotes.length === 0) {
    if (!allowFallbackIfUnanimous) {
      return { kind: 'CHOICE', needsBackupSwap: true, tally };
    }
    const otherOptions = counts.filter((c) => c.option.id !== winners[0].option.id);
    const chosen = otherOptions[Math.floor(rng() * otherOptions.length)].option;
    const noun = qualifyingNeeded === 1 ? 'Crowd player' : 'Crowd players';
    return {
      kind: 'CHOICE',
      needsBackupSwap: false,
      tally,
      winningOptionIds: winners.map((w) => w.option.id),
      winningLabels: winners.map((w) => w.option.label),
      targetOptionId: chosen.id,
      targetOptionLabel: chosen.label,
      missionSummary: `Get ${qualifyingNeeded} ${noun} to guess "${chosen.label}" as the room's #1.`,
    };
  }

  const topNonWinnerVotes = Math.max(...nonWinnersWithVotes.map((c) => c.count));
  const candidates = nonWinnersWithVotes.filter((c) => c.count === topNonWinnerVotes);
  const target = candidates[Math.floor(rng() * candidates.length)].option;
  const noun = qualifyingNeeded === 1 ? 'Crowd player' : 'Crowd players';

  return {
    kind: 'CHOICE',
    needsBackupSwap: false,
    tally,
    winningOptionIds: winners.map((w) => w.option.id),
    winningLabels: winners.map((w) => w.option.label),
    targetOptionId: target.id,
    targetOptionLabel: target.label,
    missionSummary: `Get ${qualifyingNeeded} ${noun} to guess "${target.label}" as the room's #1.`,
  };
}

export function isSliderGuessQualifying(
  guess: number,
  direction: MissionDirection,
  threshold: number
): boolean {
  return direction === 'HIGH' ? guess >= threshold : guess <= threshold;
}

export function generateWiretapIntel(
  activePlayers: { id: string; displayName: string; badgeIcon: string; role: Role }[],
  rng: () => number = Math.random
): WiretapIntel | null {
  const riggers = activePlayers.filter((p) => p.role === 'RIGGER');
  const crowd = activePlayers.filter((p) => p.role === 'CROWD');

  if (riggers.length < 1 || crowd.length < 2) {
    return null;
  }

  const pickedRigger = riggers[Math.floor(rng() * riggers.length)];
  const crowdPool = [...crowd];
  const pickedCrowd: typeof crowd = [];

  for (let i = 0; i < 2; i++) {
    const idx = Math.floor(rng() * crowdPool.length);
    pickedCrowd.push(crowdPool[idx]);
    crowdPool.splice(idx, 1);
  }

  const trio: PartnerRef[] = [pickedRigger, ...pickedCrowd].map((p) => ({
    id: p.id,
    displayName: p.displayName,
    badgeIcon: p.badgeIcon,
  }));

  // Fisher-Yates shuffle
  for (let i = trio.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [trio[i], trio[j]] = [trio[j], trio[i]];
  }

  return { suspects: trio };
}

export interface RoundEvalPlayer {
  id: string;
  displayName: string;
  badgeIcon: string;
  role: Role;
  personalAnswer?: number | string;
  prediction?: number | string;
  accusationId?: string;
}

export interface RoundEvaluationInput {
  roundNumber: number;
  prompt: GamePrompt;
  players: RoundEvalPlayer[];
  bustThreshold: number;
  initialQualifyingNeeded: number;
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
  callbackComparison?: CallbackComparison;
}

export interface PlayerRoundStatRecord {
  playerId: string;
  roundNumber: number;
  role: Role;
  missionSucceeded: boolean;
  escaped: boolean;
  votesReceived: number;
  accusedCorrectRigger: boolean;
  isQualifyingCrowdGuess: boolean;
  sliderAbsError?: number;
}

export interface RoundEvaluationOutput {
  reveal: RevealSummary;
  breakdowns: Record<string, RoundPointBreakdown>;
  statRecords: PlayerRoundStatRecord[];
  escapedRiggerIds: string[];
}

/**
 * Pure, deterministic round resolution.
 * Strictly isolates Rigger cover guesses and Rigger decoy votes from ALL
 * mission outcomes, bust thresholds, Crowd scores, and story punchlines.
 */
export function evaluateRound(input: RoundEvaluationInput): RoundEvaluationOutput {
  const { roundNumber, prompt, players, bustThreshold, initialQualifyingNeeded } = input;
  const multiplier = roundNumber === 5 ? 2 : 1;

  const byId = new Map(players.map((p) => [p.id, p]));
  const riggers = players.filter((p) => p.role === 'RIGGER');
  const crowd = players.filter((p) => p.role === 'CROWD');
  const riggerIdSet = new Set(riggers.map((r) => r.id));

  // 1. Count Crowd accusations ONLY (Rigger decoy votes are strictly ignored!)
  const crowdVotesByTarget = new Map<string, number>();
  for (const p of players) {
    crowdVotesByTarget.set(p.id, 0);
  }
  for (const c of crowd) {
    if (c.accusationId && crowdVotesByTarget.has(c.accusationId) && c.accusationId !== c.id) {
      crowdVotesByTarget.set(c.accusationId, (crowdVotesByTarget.get(c.accusationId) ?? 0) + 1);
    }
  }

  // 2. Count valid Crowd predictions ONLY (Rigger cover guesses are strictly ignored!)
  const validCrowdGuesses = crowd.filter((c) => c.prediction !== undefined);
  const qualifyingNeeded = resolveQualifyingNeeded(
    initialQualifyingNeeded,
    crowd.length,
    validCrowdGuesses.length
  );

  const isPredictionQualifying = (val: number | string | undefined): boolean => {
    if (val === undefined) return false;
    if (prompt.kind === 'SLIDER' && input.sliderMission) {
      return isSliderGuessQualifying(
        Number(val),
        input.sliderMission.direction,
        input.sliderMission.threshold
      );
    }
    if (prompt.kind === 'CHOICE' && input.choiceMission) {
      return String(val) === input.choiceMission.targetOptionId;
    }
    return false;
  };

  const qualifyingCrowdPlayers = validCrowdGuesses.filter((c) =>
    isPredictionQualifying(c.prediction)
  );
  const qualifyingCount = qualifyingCrowdPlayers.length;
  const missionSucceeded = qualifyingCount >= qualifyingNeeded;

  // 3. Determine Rigger Bust / Escape status & Rigger scores
  const bustedRiggerIds = new Set<string>();
  const escapedRiggerIds: string[] = [];
  const breakdowns: Record<string, RoundPointBreakdown> = {};
  const statRecords: PlayerRoundStatRecord[] = [];
  const riggerOutcomes: RevealRiggerOutcome[] = [];

  for (const r of riggers) {
    const votes = crowdVotesByTarget.get(r.id) ?? 0;
    const busted = votes >= bustThreshold;
    const escaped = !busted;
    if (busted) bustedRiggerIds.add(r.id);
    if (escaped) escapedRiggerIds.push(r.id);

    const baseHeist = missionSucceeded ? 300 : 0;
    const baseEscape = escaped ? 100 : 0;
    const heistPoints = baseHeist * multiplier;
    const escapePoints = baseEscape * multiplier;
    const totalPoints = heistPoints + escapePoints;

    breakdowns[r.id] = {
      role: 'RIGGER',
      multiplier,
      accuracyPoints: 0,
      detectivePoints: 0,
      heldLinePoints: 0,
      heistPoints,
      escapePoints,
      totalPoints,
      accusedCorrectRigger: false,
      busted,
      escaped,
      votesReceived: votes,
      guessFormatted: r.prediction !== undefined ? formatPromptValue(prompt, r.prediction) : undefined,
      personalAnswerFormatted:
        r.personalAnswer !== undefined ? formatPromptValue(prompt, r.personalAnswer) : undefined,
    };

    riggerOutcomes.push({
      playerId: r.id,
      displayName: r.displayName,
      badgeIcon: r.badgeIcon,
      voteCount: votes,
      busted,
      escaped,
      heistPoints,
      escapePoints,
      totalRoundPoints: totalPoints,
      coverGuessFormatted:
        r.prediction !== undefined ? formatPromptValue(prompt, r.prediction) : undefined,
      personalAnswerFormatted:
        r.personalAnswer !== undefined ? formatPromptValue(prompt, r.personalAnswer) : 'Skipped',
    });

    statRecords.push({
      playerId: r.id,
      roundNumber,
      role: 'RIGGER',
      missionSucceeded,
      escaped,
      votesReceived: votes,
      accusedCorrectRigger: false,
      isQualifyingCrowdGuess: false,
    });
  }

  // 4. Compute Crowd scores
  for (const c of crowd) {
    const votes = crowdVotesByTarget.get(c.id) ?? 0;
    let baseAccuracy = 0;
    let sliderAbsError: number | undefined;

    if (c.prediction !== undefined) {
      if (prompt.kind === 'SLIDER' && input.sliderMission) {
        const diff = Math.abs(Number(c.prediction) - input.sliderMission.frozenMean);
        sliderAbsError = diff;
        baseAccuracy = Math.max(0, 250 - 10 * diff);
      } else if (prompt.kind === 'CHOICE' && input.choiceMission) {
        baseAccuracy = input.choiceMission.winningOptionIds.includes(String(c.prediction))
          ? 250
          : 0;
      }
    }

    const accusedCorrectRigger = Boolean(c.accusationId && riggerIdSet.has(c.accusationId));
    const baseDetective = accusedCorrectRigger ? 150 : 0;
    const baseHeldLine = !missionSucceeded ? 50 : 0;

    const accuracyPoints = baseAccuracy * multiplier;
    const detectivePoints = baseDetective * multiplier;
    const heldLinePoints = baseHeldLine * multiplier;
    const totalPoints = accuracyPoints + detectivePoints + heldLinePoints;

    const accusedPlayer = c.accusationId ? byId.get(c.accusationId) : undefined;

    breakdowns[c.id] = {
      role: 'CROWD',
      multiplier,
      accuracyPoints,
      detectivePoints,
      heldLinePoints,
      heistPoints: 0,
      escapePoints: 0,
      totalPoints,
      accusedCorrectRigger,
      accusedDisplayName: accusedPlayer?.displayName,
      votesReceived: votes,
      guessFormatted: c.prediction !== undefined ? formatPromptValue(prompt, c.prediction) : undefined,
      personalAnswerFormatted:
        c.personalAnswer !== undefined ? formatPromptValue(prompt, c.personalAnswer) : undefined,
    };

    statRecords.push({
      playerId: c.id,
      roundNumber,
      role: 'CROWD',
      missionSucceeded,
      escaped: false,
      votesReceived: votes,
      accusedCorrectRigger,
      isQualifyingCrowdGuess: isPredictionQualifying(c.prediction),
      sliderAbsError,
    });
  }

  // 5. Beat 1 Top Suspect: spotlight most-accused busted Rigger; if none busted, most-accused player overall (preferring most-accused innocent if tied or highest)
  let spotlightPlayer: RoundEvalPlayer | null = null;
  const bustedRiggersSorted = riggers
    .filter((r) => bustedRiggerIds.has(r.id))
    .sort((a, b) => (crowdVotesByTarget.get(b.id) ?? 0) - (crowdVotesByTarget.get(a.id) ?? 0));

  if (bustedRiggersSorted.length > 0) {
    spotlightPlayer = bustedRiggersSorted[0];
  } else {
    const allByVotes = [...players].sort((a, b) => {
      const diff = (crowdVotesByTarget.get(b.id) ?? 0) - (crowdVotesByTarget.get(a.id) ?? 0);
      if (diff !== 0) return diff;
      // Tie-break: spotlight innocent for comedic drama when no Rigger was busted
      if (a.role !== b.role) return a.role === 'CROWD' ? -1 : 1;
      return a.displayName.localeCompare(b.displayName);
    });
    if (allByVotes.length > 0) {
      spotlightPlayer = allByVotes[0];
    }
  }

  const topSuspect = spotlightPlayer
    ? {
        playerId: spotlightPlayer.id,
        displayName: spotlightPlayer.displayName,
        badgeIcon: spotlightPlayer.badgeIcon,
        voteCount: crowdVotesByTarget.get(spotlightPlayer.id) ?? 0,
        wasRigger: spotlightPlayer.role === 'RIGGER',
        busted: bustedRiggerIds.has(spotlightPlayer.id),
        personalAnswerFormatted:
          spotlightPlayer.personalAnswer !== undefined
            ? formatPromptValue(prompt, spotlightPlayer.personalAnswer)
            : 'Skipped Step 1',
      }
    : null;

  // 6. Beat 5 Deterministic Story Punchline & Countdown Order
  const ironicCandidates = qualifyingCrowdPlayers.filter(
    (c) => c.accusationId && bustedRiggerIds.has(c.accusationId)
  );
  const ironicPlayer = ironicCandidates[0] ?? null;
  const ironicBustedRigger = ironicPlayer?.accusationId
    ? byId.get(ironicPlayer.accusationId) ?? null
    : null;

  const ghostRigger =
    missionSucceeded
      ? riggers.find((r) => (crowdVotesByTarget.get(r.id) ?? 0) === 0) ?? null
      : null;

  const maxCrowdVotesOverall = Math.max(0, ...players.map((p) => crowdVotesByTarget.get(p.id) ?? 0));
  const topInnocent =
    maxCrowdVotesOverall > 0
      ? crowd.find((c) => (crowdVotesByTarget.get(c.id) ?? 0) === maxCrowdVotesOverall) ?? null
      : null;

  let punchline: RevealPunchline;
  let reservedLastPlayerId: string | null = null;

  if (missionSucceeded && qualifyingCount === qualifyingNeeded && ironicPlayer && ironicBustedRigger) {
    reservedLastPlayerId = ironicPlayer.id;
    const valStr = formatPromptValue(prompt, ironicPlayer.prediction!);
    punchline = {
      priority: 1,
      tag: 'DECISIVE IRONY',
      headline: `${ironicPlayer.displayName} guessed ${valStr}. They caught ${ironicBustedRigger.displayName}—and still won them the heist.`,
    };
  } else if (
    missionSucceeded &&
    qualifyingCount > qualifyingNeeded &&
    ironicPlayer &&
    ironicBustedRigger
  ) {
    punchline = {
      priority: 2,
      tag: 'CAUGHT & FOOLED',
      headline: `${ironicPlayer.displayName} caught ${ironicBustedRigger.displayName}, but still bought the bluff.`,
    };
  } else if (!missionSucceeded && qualifyingCount === qualifyingNeeded - 1) {
    punchline = {
      priority: 3,
      tag: 'HEARTBREAK MISS',
      headline: 'SO CLOSE! The Riggers missed by just ONE guess.',
    };
  } else if (missionSucceeded && ghostRigger) {
    punchline = {
      priority: 4,
      tag: 'GHOST ESCAPE',
      headline: `${ghostRigger.displayName} pulled off the heist with ZERO votes.`,
    };
  } else if (topInnocent) {
    const v = crowdVotesByTarget.get(topInnocent.id) ?? 0;
    punchline = {
      priority: 5,
      tag: 'PUBLIC ENEMY',
      headline: `${topInnocent.displayName} took ${v} ${v === 1 ? 'vote' : 'votes'}... and was completely innocent.`,
    };
  } else if (missionSucceeded) {
    punchline = {
      priority: 6,
      tag: 'HEIST COMPLETE',
      headline: `The Riggers pulled it off—${qualifyingCount} of ${qualifyingNeeded} needed Crowd guesses landed in the trap.`,
    };
  } else {
    punchline = {
      priority: 6,
      tag: 'CROWD HELD THE LINE',
      headline: `The bluff fell short—only ${qualifyingCount} of ${qualifyingNeeded} needed Crowd guesses bit.`,
    };
  }

  // Order qualifying Crowd guesses for Beat 4 countdown:
  // Sort most extreme first, saving reservedLastPlayerId (Decisive Irony) for the very end!
  const sortedQualifying = [...qualifyingCrowdPlayers].sort((a, b) => {
    if (a.id === reservedLastPlayerId) return 1;
    if (b.id === reservedLastPlayerId) return -1;
    if (prompt.kind === 'SLIDER' && input.sliderMission) {
      const av = Number(a.prediction);
      const bv = Number(b.prediction);
      return input.sliderMission.direction === 'HIGH' ? bv - av : av - bv;
    }
    return a.displayName.localeCompare(b.displayName);
  });

  const countdownOrder: RevealCountdownEntry[] = sortedQualifying.map((c) => {
    const accusedBusted =
      c.accusationId && bustedRiggerIds.has(c.accusationId)
        ? byId.get(c.accusationId)?.displayName
        : undefined;
    return {
      playerId: c.id,
      displayName: c.displayName,
      badgeIcon: c.badgeIcon,
      value: c.prediction!,
      valueFormatted: formatPromptValue(prompt, c.prediction!),
      accusedBustedRiggerName: accusedBusted,
    };
  });

  // Build allDots for TV plot (includes Rigger cover guesses tagged with role so TV can unmask them cleanly)
  const allDots: RevealDot[] = players
    .filter((p) => p.prediction !== undefined)
    .map((p) => ({
      playerId: p.id,
      displayName: p.displayName,
      badgeIcon: p.badgeIcon,
      role: p.role,
      value: p.prediction!,
      valueFormatted: formatPromptValue(prompt, p.prediction!),
      isQualifying: p.role === 'CROWD' && isPredictionQualifying(p.prediction),
      accusedPlayerId: p.accusationId,
    }));

  // Build top earners
  const topEarners = [...players]
    .map((p) => ({
      playerId: p.id,
      displayName: p.displayName,
      badgeIcon: p.badgeIcon,
      role: p.role,
      totalRoundPoints: breakdowns[p.id]?.totalPoints ?? 0,
    }))
    .sort((a, b) => b.totalRoundPoints - a.totalRoundPoints || a.displayName.localeCompare(b.displayName))
    .slice(0, 5);

  const frozenTruth: RevealSummary['frozenTruth'] =
    prompt.kind === 'SLIDER' && input.sliderMission
      ? {
          kind: 'SLIDER',
          frozenMean: input.sliderMission.frozenMean,
          frozenMeanFormatted: formatScaleValue(input.sliderMission.frozenMean, prompt.format),
        }
      : {
          kind: 'CHOICE',
          tally: input.choiceMission?.tally ?? {},
          winningOptionIds: input.choiceMission?.winningOptionIds ?? [],
          winningLabels: input.choiceMission?.winningLabels ?? [],
        };

  const missionSummary =
    prompt.kind === 'SLIDER' && input.sliderMission
      ? `Get ${qualifyingNeeded} ${qualifyingNeeded === 1 ? 'Crowd player' : 'Crowd players'} to guess ${formatScaleValue(input.sliderMission.threshold, prompt.format)} ${input.sliderMission.direction === 'HIGH' ? 'or more' : 'or less'}.`
      : `Get ${qualifyingNeeded} ${qualifyingNeeded === 1 ? 'Crowd player' : 'Crowd players'} to guess "${input.choiceMission?.targetOptionLabel ?? ''}" as #1.`;

  const reveal: RevealSummary = {
    roundNumber,
    multiplier,
    prompt,
    topSuspect,
    frozenTruth,
    callbackComparison: input.callbackComparison,
    riggers: riggerOutcomes,
    mission: {
      summary: missionSummary,
      qualifyingNeeded,
      qualifyingCount,
      missionSucceeded,
      direction: input.sliderMission?.direction,
      threshold: input.sliderMission?.threshold,
      thresholdFormatted:
        prompt.kind === 'SLIDER' && input.sliderMission
          ? formatScaleValue(input.sliderMission.threshold, prompt.format)
          : undefined,
      targetOptionId: input.choiceMission?.targetOptionId,
      targetOptionLabel: input.choiceMission?.targetOptionLabel,
    },
    allDots,
    countdownOrder,
    punchline,
    topEarners,
    bustThreshold,
  };

  return {
    reveal,
    breakdowns,
    statRecords,
    escapedRiggerIds,
  };
}

export function buildPodium(
  players: { id: string; displayName: string; badgeIcon: string; score: number }[]
): PodiumEntry[] {
  const sorted = [...players].sort(
    (a, b) => b.score - a.score || a.displayName.localeCompare(b.displayName)
  );
  let lastScore: number | null = null;
  let currentRank = 0;

  return sorted.map((p, idx) => {
    if (lastScore === null || p.score < lastScore) {
      currentRank = idx + 1;
      lastScore = p.score;
    }
    return {
      rank: currentRank,
      playerId: p.id,
      displayName: p.displayName,
      badgeIcon: p.badgeIcon,
      score: p.score,
    };
  });
}

export function computeAwards(
  players: { id: string; displayName: string; badgeIcon: string }[],
  records: PlayerRoundStatRecord[]
): AwardResult[] {
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const stats = new Map<
    string,
    {
      mastermind: number;
      lieDetector: number;
      publicEnemy: number;
      accomplice: number;
      ghost: number;
      sliderErrSum: number;
      sliderErrCount: number;
    }
  >();

  for (const p of players) {
    stats.set(p.id, {
      mastermind: 0,
      lieDetector: 0,
      publicEnemy: 0,
      accomplice: 0,
      ghost: 0,
      sliderErrSum: 0,
      sliderErrCount: 0,
    });
  }

  for (const r of records) {
    const s = stats.get(r.playerId);
    if (!s) continue;

    if (r.role === 'RIGGER') {
      if (r.missionSucceeded && r.escaped) s.mastermind += 1;
      if (r.missionSucceeded && r.votesReceived === 0) s.ghost += 1;
    } else {
      if (r.accusedCorrectRigger) s.lieDetector += 1;
      s.publicEnemy += r.votesReceived;
      if (r.missionSucceeded && r.isQualifyingCrowdGuess) s.accomplice += 1;
      if (r.sliderAbsError !== undefined) {
        s.sliderErrSum += r.sliderAbsError;
        s.sliderErrCount += 1;
      }
    }
  }

  const awards: AwardResult[] = [];

  const pushMaxAward = (
    id: AwardResult['id'],
    title: string,
    description: string,
    getter: (id: string) => number,
    formatStat: (val: number) => string
  ) => {
    let best = 0;
    for (const p of players) {
      const val = getter(p.id);
      if (val > best) best = val;
    }
    if (best <= 0) return;
    const winners = players
      .filter((p) => getter(p.id) === best)
      .map((p) => ({
        playerId: p.id,
        displayName: p.displayName,
        badgeIcon: p.badgeIcon,
        statLabel: formatStat(best),
      }));
    awards.push({ id, title, description, winners });
  };

  pushMaxAward(
    'MASTERMIND',
    'The Mastermind',
    'Most successful heists while escaping capture.',
    (id) => stats.get(id)?.mastermind ?? 0,
    (v) => `${v} clean ${v === 1 ? 'heist' : 'heists'}`
  );

  pushMaxAward(
    'LIE_DETECTOR',
    'The Human Lie Detector',
    'Most correct Crowd accusations.',
    (id) => stats.get(id)?.lieDetector ?? 0,
    (v) => `${v} ${v === 1 ? 'Rigger' : 'Riggers'} caught`
  );

  pushMaxAward(
    'PUBLIC_ENEMY',
    'Public Enemy #1',
    'Most Crowd accusations received while completely innocent.',
    (id) => stats.get(id)?.publicEnemy ?? 0,
    (v) => `${v} innocent ${v === 1 ? 'vote' : 'votes'}`
  );

  pushMaxAward(
    'ACCOMPLICE',
    'The Accomplice',
    'Most successful Rigger heists fueled by their Crowd guess.',
    (id) => stats.get(id)?.accomplice ?? 0,
    (v) => `${v} ${v === 1 ? 'heist' : 'heists'} assisted`
  );

  pushMaxAward(
    'GHOST',
    'The Ghost',
    'Most successful heists as a Rigger with zero Crowd votes.',
    (id) => stats.get(id)?.ghost ?? 0,
    (v) => `${v} zero-vote ${v === 1 ? 'heist' : 'heists'}`
  );

  // Mind Reader: lowest mean absolute error across valid Crowd slider predictions
  let bestMae: number | null = null;
  const maeMap = new Map<string, number>();
  for (const p of players) {
    const s = stats.get(p.id);
    if (s && s.sliderErrCount > 0) {
      const mae = s.sliderErrSum / s.sliderErrCount;
      maeMap.set(p.id, mae);
      if (bestMae === null || mae < bestMae) {
        bestMae = mae;
      }
    }
  }

  if (bestMae !== null) {
    const winners = players
      .filter((p) => {
        const mae = maeMap.get(p.id);
        return mae !== undefined && Math.abs(mae - bestMae!) < 1e-9;
      })
      .map((p) => ({
        playerId: p.id,
        displayName: playerMap.get(p.id)!.displayName,
        badgeIcon: playerMap.get(p.id)!.badgeIcon,
        statLabel: `${bestMae!.toFixed(1)} avg error`,
      }));

    awards.push({
      id: 'MIND_READER',
      title: 'The Mind Reader',
      description: 'Lowest average prediction error across Crowd slider rounds.',
      winners,
    });
  }

  return awards;
}

/**
 * Generates a unique, readable displayName when duplicate player names join.
 */
export function resolveUniqueDisplayName(
  rawName: string,
  existingDisplayNames: string[]
): string {
  const cleaned = rawName.trim().replace(/\s+/g, ' ').slice(0, 18) || 'Player';
  const taken = new Set(existingDisplayNames.map((n) => n.toLowerCase()));
  if (!taken.has(cleaned.toLowerCase())) {
    return cleaned;
  }
  let suffix = 2;
  while (taken.has(`${cleaned} #${suffix}`.toLowerCase())) {
    suffix += 1;
  }
  return `${cleaned} #${suffix}`;
}
