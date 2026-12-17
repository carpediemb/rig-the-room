import { describe, expect, it } from 'vitest';
import {
  assignRiggers,
  computeAwards,
  computeChoiceMission,
  computeSliderMission,
  evaluateRound,
  generateWiretapIntel,
  getScalingRules,
  isSliderGuessQualifying,
  resolveUniqueDisplayName,
  type RoundEvalPlayer,
} from '../engine';
import { CLASSIC_SLIDER_PROMPTS, UNDERDOG_CHOICE_PROMPTS } from '../prompts';

const sliderPrompt = CLASSIC_SLIDER_PROMPTS[0]; // $0-$100 hike
const choicePrompt = UNDERDOG_CHOICE_PROMPTS[0]; // 4 choices

describe('Rig the Room — Automated Verification Checklist', () => {
  it('1. Cover Isolation Test: changing Rigger cover guesses or decoy votes produces zero diff in frozenMean, qualifyingCount, bustCount, or Crowd scores', () => {
    const basePlayers = (
      mikeCover: number,
      sarahCover: number,
      mikeDecoy: string,
      sarahDecoy: string
    ): RoundEvalPlayer[] => [
      { id: 'mike', displayName: 'Mike', badgeIcon: '◆', role: 'RIGGER', personalAnswer: 5, prediction: mikeCover, accusationId: mikeDecoy },
      { id: 'sarah', displayName: 'Sarah', badgeIcon: '▲', role: 'RIGGER', personalAnswer: 40, prediction: sarahCover, accusationId: sarahDecoy },
      { id: 'p1', displayName: 'Jess', badgeIcon: '●', role: 'CROWD', personalAnswer: 50, prediction: 65, accusationId: 'mike' },
      { id: 'p2', displayName: 'Sam', badgeIcon: '■', role: 'CROWD', personalAnswer: 60, prediction: 70, accusationId: 'mike' },
      { id: 'p3', displayName: 'Ari', badgeIcon: '★', role: 'CROWD', personalAnswer: 55, prediction: 75, accusationId: 'mike' },
      { id: 'p4', displayName: 'Lin', badgeIcon: '✦', role: 'CROWD', personalAnswer: 45, prediction: 48, accusationId: 'p5' },
      { id: 'p5', displayName: 'Dev', badgeIcon: '⬟', role: 'CROWD', personalAnswer: 70, prediction: 52, accusationId: 'p4' },
      { id: 'p6', displayName: 'Kai', badgeIcon: '⬢', role: 'CROWD', personalAnswer: 75, prediction: 44, accusationId: 'sarah' },
    ];

    const runA = evaluateRound({
      roundNumber: 2,
      prompt: sliderPrompt,
      players: basePlayers(99, 98, 'p4', 'p4'),
      bustThreshold: 3,
      initialQualifyingNeeded: 3,
      sliderMission: {
        frozenMean: 50,
        direction: 'HIGH',
        threshold: 65,
        missionSummary: 'Get 3 Crowd players to guess $65 or more.',
      },
    });

    const runB = evaluateRound({
      roundNumber: 2,
      prompt: sliderPrompt,
      players: basePlayers(0, 1, 'sarah', 'mike'),
      bustThreshold: 3,
      initialQualifyingNeeded: 3,
      sliderMission: {
        frozenMean: 50,
        direction: 'HIGH',
        threshold: 65,
        missionSummary: 'Get 3 Crowd players to guess $65 or more.',
      },
    });

    expect(runA.reveal.frozenTruth).toEqual(runB.reveal.frozenTruth);
    expect(runA.reveal.mission.qualifyingCount).toBe(runB.reveal.mission.qualifyingCount);
    expect(runA.reveal.mission.missionSucceeded).toBe(runB.reveal.mission.missionSucceeded);
    expect(runA.reveal.riggers.map((r) => ({ id: r.playerId, votes: r.voteCount, busted: r.busted }))).toEqual(
      runB.reveal.riggers.map((r) => ({ id: r.playerId, votes: r.voteCount, busted: r.busted }))
    );

    for (const crowdId of ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']) {
      expect(runA.breakdowns[crowdId]).toEqual(runB.breakdowns[crowdId]);
    }
  });

  it('2. Boundary Test: Crowd guess equal to frozenMean + shift (or - shift) qualifies inclusively', () => {
    expect(isSliderGuessQualifying(65, 'HIGH', 65)).toBe(true);
    expect(isSliderGuessQualifying(64, 'HIGH', 65)).toBe(false);
    expect(isSliderGuessQualifying(35, 'LOW', 35)).toBe(true);
    expect(isSliderGuessQualifying(36, 'LOW', 35)).toBe(false);
  });

  it('3. Scoring Regression Test — Case A & Case B match spec points verbatim', () => {
    const buildPlayers = (jessGuess: number): RoundEvalPlayer[] => [
      { id: 'mike', displayName: 'Mike', badgeIcon: '◆', role: 'RIGGER', personalAnswer: 5, prediction: 70, accusationId: 'p4' },
      { id: 'sarah', displayName: 'Sarah', badgeIcon: '▲', role: 'RIGGER', personalAnswer: 45, prediction: 68, accusationId: 'p4' },
      { id: 'jess', displayName: 'Jess', badgeIcon: '●', role: 'CROWD', personalAnswer: 50, prediction: jessGuess, accusationId: 'mike' },
      { id: 'p2', displayName: 'Sam', badgeIcon: '■', role: 'CROWD', personalAnswer: 55, prediction: 70, accusationId: 'mike' },
      { id: 'p3', displayName: 'Ari', badgeIcon: '★', role: 'CROWD', personalAnswer: 60, prediction: 75, accusationId: 'mike' },
      { id: 'p4', displayName: 'Lin', badgeIcon: '✦', role: 'CROWD', personalAnswer: 40, prediction: 50, accusationId: 'sarah' },
      { id: 'p5', displayName: 'Dev', badgeIcon: '⬟', role: 'CROWD', personalAnswer: 50, prediction: 45, accusationId: 'p4' },
      { id: 'p6', displayName: 'Kai', badgeIcon: '⬢', role: 'CROWD', personalAnswer: 50, prediction: 42, accusationId: 'p5' },
    ];

    // Case A: Jess guesses 65 -> mission succeeds (3 qualifying: 65, 70, 75), Decisive Irony triggered!
    const caseA = evaluateRound({
      roundNumber: 2,
      prompt: sliderPrompt,
      players: buildPlayers(65),
      bustThreshold: 3,
      initialQualifyingNeeded: 3,
      sliderMission: {
        frozenMean: 50,
        direction: 'HIGH',
        threshold: 65,
        missionSummary: 'Get 3 Crowd players to guess $65 or more.',
      },
    });

    expect(caseA.reveal.mission.missionSucceeded).toBe(true);
    expect(caseA.breakdowns['mike'].totalPoints).toBe(300); // Busted: +300 heist, 0 escape
    expect(caseA.breakdowns['sarah'].totalPoints).toBe(400); // Escaped: +300 heist, +100 escape
    expect(caseA.breakdowns['jess'].accuracyPoints).toBe(100);
    expect(caseA.breakdowns['jess'].detectivePoints).toBe(150);
    expect(caseA.breakdowns['jess'].heldLinePoints).toBe(0);
    expect(caseA.breakdowns['jess'].totalPoints).toBe(250);
    // Decisive Irony punchline + Jess reserved for last in countdown!
    expect(caseA.reveal.punchline.priority).toBe(1);
    expect(caseA.reveal.countdownOrder[caseA.reveal.countdownOrder.length - 1].playerId).toBe('jess');

    // Case B: Jess guesses 64 -> mission fails (only 2 qualifying: 70, 75) -> Heartbreak Miss!
    const caseB = evaluateRound({
      roundNumber: 2,
      prompt: sliderPrompt,
      players: buildPlayers(64),
      bustThreshold: 3,
      initialQualifyingNeeded: 3,
      sliderMission: {
        frozenMean: 50,
        direction: 'HIGH',
        threshold: 65,
        missionSummary: 'Get 3 Crowd players to guess $65 or more.',
      },
    });

    expect(caseB.reveal.mission.missionSucceeded).toBe(false);
    expect(caseB.breakdowns['mike'].totalPoints).toBe(0);
    expect(caseB.breakdowns['sarah'].totalPoints).toBe(100);
    expect(caseB.breakdowns['jess'].accuracyPoints).toBe(110);
    expect(caseB.breakdowns['jess'].detectivePoints).toBe(150);
    expect(caseB.breakdowns['jess'].heldLinePoints).toBe(50);
    expect(caseB.breakdowns['jess'].totalPoints).toBe(310);
    expect(caseB.reveal.punchline.priority).toBe(3);

    // Round 5 doubles all points
    const round5 = evaluateRound({
      roundNumber: 5,
      prompt: sliderPrompt,
      players: buildPlayers(64),
      bustThreshold: 3,
      initialQualifyingNeeded: 3,
      sliderMission: {
        frozenMean: 50,
        direction: 'HIGH',
        threshold: 65,
        missionSummary: 'Get 3 Crowd players to guess $65 or more.',
      },
    });
    expect(round5.breakdowns['jess'].totalPoints).toBe(620);
    expect(round5.breakdowns['sarah'].totalPoints).toBe(200);
  });

  it('4. 20-Player Vote Split Test: 16 Crowd players split 4/4/4/4 across 4 Riggers -> all 4 Riggers busted', () => {
    const scaling = getScalingRules(20);
    expect(scaling.riggerCount).toBe(4);
    expect(scaling.crowdCount).toBe(16);
    expect(scaling.bustThreshold).toBe(4);
    expect(scaling.qualifyingNeeded).toBe(Math.round(0.42 * 16)); // 7

    const riggers: RoundEvalPlayer[] = ['r1', 'r2', 'r3', 'r4'].map((id, i) => ({
      id,
      displayName: `Rigger${i + 1}`,
      badgeIcon: '◆',
      role: 'RIGGER',
      personalAnswer: 50,
      prediction: 80,
      accusationId: 'c1',
    }));

    const crowd: RoundEvalPlayer[] = Array.from({ length: 16 }, (_, idx) => ({
      id: `c${idx + 1}`,
      displayName: `Crowd${idx + 1}`,
      badgeIcon: '●',
      role: 'CROWD',
      personalAnswer: 50,
      prediction: 50,
      accusationId: `r${(idx % 4) + 1}`, // exact 4/4/4/4 split
    }));

    const res = evaluateRound({
      roundNumber: 1,
      prompt: sliderPrompt,
      players: [...riggers, ...crowd],
      bustThreshold: scaling.bustThreshold,
      initialQualifyingNeeded: scaling.qualifyingNeeded,
      sliderMission: {
        frozenMean: 50,
        direction: 'HIGH',
        threshold: 65,
        missionSummary: 'Get 7 Crowd players to guess $65 or more.',
      },
    });

    expect(res.reveal.riggers.every((r) => r.busted && r.voteCount === 4)).toBe(true);
    expect(res.escapedRiggerIds).toHaveLength(0);
  });

  it('5. Wiretap Integrity Test: Round 4 Wiretap always contains exactly 1 active Rigger and 2 distinct active Crowd players', () => {
    const activePlayers = [
      { id: 'r1', displayName: 'R1', badgeIcon: '◆', role: 'RIGGER' as const },
      { id: 'r2', displayName: 'R2', badgeIcon: '▲', role: 'RIGGER' as const },
      { id: 'c1', displayName: 'C1', badgeIcon: '●', role: 'CROWD' as const },
      { id: 'c2', displayName: 'C2', badgeIcon: '■', role: 'CROWD' as const },
      { id: 'c3', displayName: 'C3', badgeIcon: '★', role: 'CROWD' as const },
      { id: 'c4', displayName: 'C4', badgeIcon: '✦', role: 'CROWD' as const },
    ];
    const roleMap = new Map(activePlayers.map((p) => [p.id, p.role]));

    for (let trial = 0; trial < 100; trial++) {
      const intel = generateWiretapIntel(activePlayers);
      expect(intel).not.toBeNull();
      expect(intel!.suspects).toHaveLength(3);
      const ids = intel!.suspects.map((s) => s.id);
      expect(new Set(ids).size).toBe(3); // all distinct
      const riggerHits = ids.filter((id) => roleMap.get(id) === 'RIGGER').length;
      const crowdHits = ids.filter((id) => roleMap.get(id) === 'CROWD').length;
      expect(riggerHits).toBe(1);
      expect(crowdHits).toBe(2);
    }
  });
});

describe('Additional Engine Guarantees', () => {
  it('enforces slider bounds when frozenMean is extreme', () => {
    const highMission = computeSliderMission([92, 95, 90, 88], sliderPrompt, 3);
    expect(highMission.direction).toBe('LOW');
    expect(highMission.threshold).toBeLessThanOrEqual(sliderPrompt.max);
    expect(highMission.threshold).toBeGreaterThanOrEqual(sliderPrompt.min);

    const lowMission = computeSliderMission([5, 10, 8, 12], sliderPrompt, 3);
    expect(lowMission.direction).toBe('HIGH');
    expect(lowMission.threshold).toBeGreaterThanOrEqual(15);
  });

  it('requests backup swap on unanimous or 4-way tied Underdog Hijack', () => {
    const unanimous = computeChoiceMission(['a', 'a', 'a', 'a'], choicePrompt, 2);
    expect(unanimous.needsBackupSwap).toBe(true);

    const fourWayTie = computeChoiceMission(['a', 'b', 'c', 'd'], choicePrompt, 2);
    expect(fourWayTie.needsBackupSwap).toBe(true);

    const normal = computeChoiceMission(['a', 'a', 'a', 'b', 'b', 'c'], choicePrompt, 3);
    expect(normal.needsBackupSwap).toBe(false);
    if (!normal.needsBackupSwap) {
      expect(normal.winningOptionIds).toEqual(['a']);
      expect(normal.targetOptionId).toBe('b');
    }
  });

  it('weighted role rotation favors players who have not been Rigger yet', () => {
    const players = Array.from({ length: 8 }, (_, i) => ({
      id: `p${i}`,
      timesRigger: i < 2 ? 1 : 0,
    }));
    let freshPicks = 0;
    let repeatPicks = 0;
    for (let i = 0; i < 400; i++) {
      const picked = assignRiggers(players, 2);
      expect(picked.size).toBe(2);
      for (const id of picked) {
        if (id === 'p0' || id === 'p1') repeatPicks++;
        else freshPicks++;
      }
    }
    expect(freshPicks).toBeGreaterThan(repeatPicks * 6);
  });

  it('deduplicates player names cleanly and computes awards with shared ties', () => {
    expect(resolveUniqueDisplayName('Alex', [])).toBe('Alex');
    expect(resolveUniqueDisplayName('Alex', ['Alex'])).toBe('Alex #2');
    expect(resolveUniqueDisplayName('alex', ['Alex', 'Alex #2'])).toBe('alex #3');

    const awards = computeAwards(
      [
        { id: 'a', displayName: 'Alice', badgeIcon: '◆' },
        { id: 'b', displayName: 'Bob', badgeIcon: '▲' },
      ],
      [
        {
          playerId: 'a',
          roundNumber: 1,
          role: 'RIGGER',
          missionSucceeded: true,
          escaped: true,
          votesReceived: 0,
          accusedCorrectRigger: false,
          isQualifyingCrowdGuess: false,
        },
        {
          playerId: 'b',
          roundNumber: 1,
          role: 'CROWD',
          missionSucceeded: true,
          escaped: false,
          votesReceived: 2,
          accusedCorrectRigger: false,
          isQualifyingCrowdGuess: true,
          sliderAbsError: 4,
        },
      ]
    );
    expect(awards.find((aw) => aw.id === 'MASTERMIND')?.winners[0].playerId).toBe('a');
    expect(awards.find((aw) => aw.id === 'GHOST')?.winners[0].playerId).toBe('a');
    expect(awards.find((aw) => aw.id === 'PUBLIC_ENEMY')?.winners[0].playerId).toBe('b');
    expect(awards.find((aw) => aw.id === 'ACCOMPLICE')?.winners[0].playerId).toBe('b');
    expect(awards.find((aw) => aw.id === 'MIND_READER')?.winners[0].playerId).toBe('b');
    // Lie Detector skipped because no eligible winner!
    expect(awards.find((aw) => aw.id === 'LIE_DETECTOR')).toBeUndefined();
  });
});
