import React, { useEffect } from 'react';

interface LobbyBriefingProps {
  slide: number;
  onChangeSlide: (slide: number | null) => void;
}

const SLIDES = [
  {
    kicker: 'HOW TO PLAY · 1 OF 6',
    title: 'One Honest Answer. One Giant Bluff.',
    body: 'Rig the Room is a 5-round social manipulation game played together on this TV and your phones. No apps, no accounts—just talk, bluff, and read the room.',
    cards: [
      {
        heading: 'Everyone Starts Equal',
        text: 'At the start of every round, nobody has a secret role yet. You answer one opinion question honestly for yourself.',
      },
      {
        heading: 'The Truth Is Frozen',
        text: 'The room’s honest Step 1 average is locked in secret. That hidden number is what the rest of the round fights over.',
      },
    ],
  },
  {
    kicker: 'HOW TO PLAY · 2 OF 6',
    title: 'Step 1 (Blue) vs. Step 2 (Amber)',
    body: 'Your phone changes color so you never mix up the two slider steps:',
    cards: [
      {
        heading: 'BLUE = Answer for YOURSELF',
        text: 'Be honest! What would YOU pay or choose? Your answer creates the room’s frozen average.',
      },
      {
        heading: 'AMBER = Guess the ROOM',
        text: 'After debating out loud, lock in your best guess of what the room originally averaged in Step 1.',
      },
    ],
  },
  {
    kicker: 'HOW TO PLAY · 3 OF 6',
    title: 'Secret Roles: Crowd vs. Riggers',
    body: 'Right after Step 1 locks, check your phone privately. Both roles look identical from across the couch—hold or tap to peek.',
    cards: [
      {
        heading: 'The Crowd',
        text: 'Guess close to the frozen Step 1 average and accuse a Rigger. Don’t fall for loud exaggeration!',
      },
      {
        heading: 'The Riggers (Secret Team)',
        text: 'You see your partners and a secret Target Threshold (e.g., “$65 or more”). Push enough Crowd guesses past that line!',
      },
    ],
  },
  {
    kicker: 'HOW TO PLAY · 4 OF 6',
    title: 'Debate Out Loud—Lying Is Encouraged',
    body: 'You have 35–40 seconds to talk as a room before guessing. Share your “answer,” interrogate quiet players, or sell a convincing fake take.',
    cards: [
      {
        heading: 'For Riggers',
        text: 'Don’t just scream “100!”—subtle anchoring and backing up your partner wins heists and keeps you off the suspect list.',
      },
      {
        heading: 'For the Crowd',
        text: 'Listen for people pushing the room too hard in one direction—or agreeing suspiciously fast with one specific person.',
      },
    ],
  },
  {
    kicker: 'HOW TO PLAY · 5 OF 6',
    title: 'Accuse a Suspect & Watch the Reveal',
    body: 'All guesses drop onto the TV anonymously—including Riggers’ cover guesses. Then everyone picks 1 suspect before the 6-beat story reveal unmasks the truth.',
    cards: [
      {
        heading: 'Crowd Scoring',
        text: 'Up to +250 Accuracy, +150 Detective for accusing ANY Rigger, and +50 Held the Line if the heist fails.',
      },
      {
        heading: 'Rigger Scoring',
        text: '+300 Heist if enough Crowd guesses cross the target, plus +100 Escape if you stay under the Bust vote threshold.',
      },
    ],
  },
  {
    kicker: 'HOW TO PLAY · 6 OF 6',
    title: 'Three Twists Across 5 Rounds',
    body: 'Each match runs ~15 minutes and escalates all the way to a double-points finale:',
    cards: [
      {
        heading: 'Round 3: Underdog Hijack',
        text: '4 multiple-choice answers! Riggers secretly try to convince the Crowd that the #2 runner-up actually won.',
      },
      {
        heading: 'Round 4: The Wiretap',
        text: 'Before voting, TV flashes 3 names—exactly ONE of them is a Rigger. Everyone stays eligible to accuse.',
      },
      {
        heading: 'Round 5: Callback Finale (2×)',
        text: 'Replays Round 1’s exact question with a twist naming an escaped Rigger—and every point counts DOUBLE!',
      },
    ],
  },
];

export const LobbyBriefing: React.FC<LobbyBriefingProps> = ({ slide, onChangeSlide }) => {
  const safeIndex = Math.max(0, Math.min(SLIDES.length - 1, slide));
  const current = SLIDES[safeIndex];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        if (safeIndex < SLIDES.length - 1) onChangeSlide(safeIndex + 1);
        else onChangeSlide(null);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (safeIndex > 0) onChangeSlide(safeIndex - 1);
      } else if (e.key === 'Escape') {
        onChangeSlide(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [safeIndex, onChangeSlide]);

  return (
    <div className="briefing-stage" aria-live="polite">
      <div className="briefing-progress">
        {SLIDES.map((_, idx) => (
          <div key={idx} className={`briefing-pip ${idx <= safeIndex ? 'active' : ''}`} />
        ))}
      </div>

      <div>
        <div className="briefing-kicker">{current.kicker}</div>
        <h2 className="briefing-title">{current.title}</h2>
      </div>

      <p className="briefing-body">{current.body}</p>

      <div className="briefing-visual-grid">
        {current.cards.map((card) => (
          <div key={card.heading} className="briefing-callout">
            <h4>{card.heading}</h4>
            <p>{card.text}</p>
          </div>
        ))}
      </div>

      <div className="briefing-controls">
        <button type="button" className="btn btn-ghost" onClick={() => onChangeSlide(null)}>
          Exit Briefing
        </button>

        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={safeIndex === 0}
            onClick={() => onChangeSlide(safeIndex - 1)}
          >
            Back
          </button>
          {safeIndex < SLIDES.length - 1 ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onChangeSlide(safeIndex + 1)}
            >
              Next Slide
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => onChangeSlide(null)}>
              Done — Back to Lobby
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
