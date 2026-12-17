import type { CallbackPair, ChoicePrompt, GamePrompt, ScaleFormat, SliderPrompt } from './types';

export const CALLBACK_PAIRS: CallbackPair[] = [
  {
    id: 'cb-laugh',
    round1: {
      id: 'r1-laugh',
      kind: 'SLIDER',
      text: 'We win $10,000 if nobody in this room laughs for two minutes. What are our odds?',
      min: 0,
      max: 100,
      format: 'PERCENT',
      lowLabel: 'Zero chance',
      highLabel: 'Easy money',
    },
    round5Template:
      'Same $10,000 challenge—except now {PLAYER} wins $1,000 if they make one of us laugh. What are our odds now?',
  },
  {
    id: 'cb-escape-room',
    round1: {
      id: 'r1-escape-room',
      kind: 'SLIDER',
      text: 'Everyone in this room is locked in a notoriously hard escape room with 60 minutes on the clock. What are our odds of escaping?',
      min: 0,
      max: 100,
      format: 'PERCENT',
      lowLabel: 'Trapped forever',
      highLabel: 'Out in 40 mins',
    },
    round5Template:
      'Same escape room—except {PLAYER} is the only one allowed to touch any clues or locks. What are our odds now?',
  },
  {
    id: 'cb-restaurant',
    round1: {
      id: 'r1-restaurant',
      kind: 'SLIDER',
      text: 'This room has to open and run a packed pop-up restaurant for one night without getting shut down. What are our odds of surviving?',
      min: 0,
      max: 100,
      format: 'PERCENT',
      lowLabel: 'Health violation',
      highLabel: 'Michelin star',
    },
    round5Template:
      'Same packed pop-up restaurant—except {PLAYER} is the head chef screaming orders at everyone. What are our odds now?',
  },
  {
    id: 'cb-roadtrip',
    round1: {
      id: 'r1-roadtrip',
      kind: 'SLIDER',
      text: 'We all pile into one van for a 14-hour cross-country road trip. What are the odds we arrive still liking each other?',
      min: 0,
      max: 100,
      format: 'PERCENT',
      lowLabel: 'Total mutiny',
      highLabel: 'Best trip ever',
    },
    round5Template:
      'Same 14-hour van trip—except {PLAYER} has sole, unchallenged control of the aux cord the entire drive. What are our odds now?',
  },
  {
    id: 'cb-secret',
    round1: {
      id: 'r1-secret',
      kind: 'SLIDER',
      text: 'Someone tells this entire room a juicy secret about a mutual friend. What are the odds nobody leaks it for a full month?',
      min: 0,
      max: 100,
      format: 'PERCENT',
      lowLabel: 'Leaked tonight',
      highLabel: 'Vault tight',
    },
    round5Template:
      'Same juicy secret—except {PLAYER} is offered a free fancy dinner to spill it. What are the odds it stays secret now?',
  },
];

export const CLASSIC_SLIDER_PROMPTS: SliderPrompt[] = [
  // Seed prompts verbatim from specification
  {
    id: 'sl-hike',
    kind: 'SLIDER',
    text: "What's the most you'd pay to skip a mandatory 6 a.m. hike on a group vacation?",
    min: 0,
    max: 100,
    format: 'CURRENCY',
    lowLabel: '$0 (I love hikes)',
    highLabel: '$100 (Take my card)',
  },
  {
    id: 'sl-groupchat',
    kind: 'SLIDER',
    text: 'How much would you pay to stop your group chat from being published as a hardcover book?',
    min: 0,
    max: 100,
    format: 'CURRENCY',
    lowLabel: '$0 (Publish it)',
    highLabel: '$100 (Burn the proofs)',
  },
  {
    id: 'sl-airplane',
    kind: 'SLIDER',
    text: 'What percentage of this room genuinely thinks they could land a commercial airplane with radio instructions?',
    min: 0,
    max: 100,
    format: 'PERCENT',
    lowLabel: '0% (Realistic)',
    highLabel: '100% (Pure hubris)',
  },
  {
    id: 'sl-cabin',
    kind: 'SLIDER',
    text: 'What are the odds everyone here survives a weekend cabin trip with zero phones?',
    min: 0,
    max: 100,
    format: 'PERCENT',
    lowLabel: '0% (Panic)',
    highLabel: '100% (Bliss)',
  },
  {
    id: 'sl-surprise',
    kind: 'SLIDER',
    text: 'How likely is someone in this room to accidentally ruin a surprise party?',
    min: 0,
    max: 100,
    format: 'PERCENT',
    lowLabel: '0% (Air-tight)',
    highLabel: '100% (Guaranteed)',
  },
  {
    id: 'sl-clapping',
    kind: 'SLIDER',
    text: "Rate 'clapping when a plane lands' from 0 (Straight to Jail) to 100 (Pure Joy).",
    min: 0,
    max: 100,
    format: 'RATING',
    lowLabel: 'Straight to Jail',
    highLabel: 'Pure Joy',
  },
  // Expanded curated sliders
  {
    id: 'sl-middle-seat',
    kind: 'SLIDER',
    text: "What's the most you'd pay to upgrade out of a middle seat on a 5-hour flight?",
    min: 0,
    max: 100,
    format: 'CURRENCY',
    lowLabel: '$0 (I can sleep anywhere)',
    highLabel: '$100 (Worth every cent)',
  },
  {
    id: 'sl-browser-history',
    kind: 'SLIDER',
    text: 'How much would you pay to keep your last 30 days of search history off the big screen right now?',
    min: 0,
    max: 100,
    format: 'CURRENCY',
    lowLabel: '$0 (Nothing to hide)',
    highLabel: '$100 (Shut it down)',
  },
  {
    id: 'sl-bear-fight',
    kind: 'SLIDER',
    text: 'What percentage of this room secretly thinks they could beat a goose in one-on-one combat?',
    min: 0,
    max: 100,
    format: 'PERCENT',
    lowLabel: '0% (Respect the goose)',
    highLabel: '100% (Easy win)',
  },
  {
    id: 'sl-karaoke',
    kind: 'SLIDER',
    text: "What's the minimum cash you'd need to sing solo karaoke stone-cold sober at a packed bar?",
    min: 0,
    max: 100,
    format: 'CURRENCY',
    lowLabel: "$0 (I'll do it free)",
    highLabel: '$100 (Pay up)',
  },
  {
    id: 'sl-voice-notes',
    kind: 'SLIDER',
    text: "Rate 'receiving a 4-minute voice note instead of a text' from 0 (Crime) to 100 (Cozy Podcast).",
    min: 0,
    max: 100,
    format: 'RATING',
    lowLabel: 'Actual Crime',
    highLabel: 'Cozy Podcast',
  },
  {
    id: 'sl-reply-all',
    kind: 'SLIDER',
    text: 'How likely is someone in this room to reply-all to a 200-person email by accident this year?',
    min: 0,
    max: 100,
    format: 'PERCENT',
    lowLabel: '0% (Professionals)',
    highLabel: '100% (Already happened)',
  },
  {
    id: 'sl-pineapple-pizza',
    kind: 'SLIDER',
    text: "Rate 'pineapple on pizza' from 0 (Culinary Felony) to 100 (Elite Topping).",
    min: 0,
    max: 100,
    format: 'RATING',
    lowLabel: 'Culinary Felony',
    highLabel: 'Elite Topping',
  },
  {
    id: 'sl-dishwasher',
    kind: 'SLIDER',
    text: "What's the most you'd pay per week so you never have to fold laundry again?",
    min: 0,
    max: 100,
    format: 'CURRENCY',
    lowLabel: '$0 (I like folding)',
    highLabel: '$100 (Shut up and take it)',
  },
  {
    id: 'sl-zombie',
    kind: 'SLIDER',
    text: 'What percentage of this room would survive the first 30 days of a movie-style zombie apocalypse?',
    min: 0,
    max: 100,
    format: 'PERCENT',
    lowLabel: '0% (Doomed)',
    highLabel: '100% (Built different)',
  },
  {
    id: 'sl-late-friend',
    kind: 'SLIDER',
    text: "Rate 'showing up 20 minutes late holding an iced coffee' from 0 (Unforgivable) to 100 (Iconic Energy).",
    min: 0,
    max: 100,
    format: 'RATING',
    lowLabel: 'Unforgivable',
    highLabel: 'Iconic Energy',
  },
  {
    id: 'sl-split-bill',
    kind: 'SLIDER',
    text: "Rate 'splitting a big group dinner bill evenly when someone ordered three cocktails' from 0 (Robbery) to 100 (Keep the Peace).",
    min: 0,
    max: 100,
    format: 'RATING',
    lowLabel: 'Robbery',
    highLabel: 'Keep the Peace',
  },
  {
    id: 'sl-alarm',
    kind: 'SLIDER',
    text: 'What percentage of this room sets more than three alarms every morning?',
    min: 0,
    max: 100,
    format: 'PERCENT',
    lowLabel: '0% (One and done)',
    highLabel: '100% (Snooze army)',
  },
  {
    id: 'sl-theme-park',
    kind: 'SLIDER',
    text: "What's the most you'd pay for a skip-the-line pass on a busy Saturday at a theme park?",
    min: 0,
    max: 100,
    format: 'CURRENCY',
    lowLabel: '$0 (Lines build character)',
    highLabel: '$100 (No waiting ever)',
  },
  {
    id: 'sl-small-talk',
    kind: 'SLIDER',
    text: "Rate 'making small talk with the person next to you on a flight' from 0 (Put Headphones On) to 100 (Love Meeting People).",
    min: 0,
    max: 100,
    format: 'RATING',
    lowLabel: 'Headphones Immediately',
    highLabel: 'Love Meeting People',
  },
  {
    id: 'sl-trivia',
    kind: 'SLIDER',
    text: 'What are the odds this room wins first place at a random local bar trivia night?',
    min: 0,
    max: 100,
    format: 'PERCENT',
    lowLabel: '0% (Last place)',
    highLabel: '100% (Free bar tab)',
  },
  {
    id: 'sl-ghosting',
    kind: 'SLIDER',
    text: 'How much would you pay to teleport straight home the instant your social battery hits zero at a party?',
    min: 0,
    max: 100,
    format: 'CURRENCY',
    lowLabel: '$0 (I say goodbye)',
    highLabel: '$100 (Beam me out)',
  },
];

export const UNDERDOG_CHOICE_PROMPTS: ChoicePrompt[] = [
  // Seed prompts verbatim from specification
  {
    id: 'ch-betrayal',
    kind: 'CHOICE',
    text: 'Which is the worst betrayal?',
    options: [
      { id: 'a', label: 'Spoiling a show finale' },
      { id: 'b', label: 'Eating your labeled leftovers' },
      { id: 'c', label: 'Texting "on my way" from the shower' },
      { id: 'd', label: 'Posting the group photo only they look good in' },
    ],
  },
  {
    id: 'ch-snack',
    kind: 'CHOICE',
    text: 'Best road-trip gas station snack?',
    options: [
      { id: 'a', label: 'Beef Jerky' },
      { id: 'b', label: 'Kettle Chips' },
      { id: 'c', label: 'Sour Gummy Worms' },
      { id: 'd', label: 'Trail Mix' },
    ],
  },
  {
    id: 'ch-cancel',
    kind: 'CHOICE',
    text: 'Most forgivable reason to cancel plans last minute?',
    options: [
      { id: 'a', label: 'Migraine' },
      { id: 'b', label: 'Pet is acting weird' },
      { id: 'c', label: 'Stuck in traffic' },
      { id: 'd', label: 'Just ran out of social battery' },
    ],
  },
  // Expanded curated 4-choice prompts
  {
    id: 'ch-superpower',
    kind: 'CHOICE',
    text: 'Best low-stakes everyday superpower?',
    options: [
      { id: 'a', label: 'Every traffic light turns green' },
      { id: 'b', label: 'Instantly fall asleep on command' },
      { id: 'c', label: 'Always pick the fastest checkout line' },
      { id: 'd', label: 'Never lose your keys, wallet, or phone' },
    ],
  },
  {
    id: 'ch-breakfast',
    kind: 'CHOICE',
    text: 'Undisputed king of weekend brunch?',
    options: [
      { id: 'a', label: 'Crispy Bacon & Eggs' },
      { id: 'b', label: 'Buttermilk Pancakes' },
      { id: 'c', label: 'Breakfast Burrito' },
      { id: 'd', label: 'Avocado Toast' },
    ],
  },
  {
    id: 'ch-annoyance',
    kind: 'CHOICE',
    text: 'Most infuriating public behavior?',
    options: [
      { id: 'a', label: 'Playing TikToks out loud without headphones' },
      { id: 'b', label: 'Stopping dead in the middle of a busy walkway' },
      { id: 'c', label: 'Standing up the second the plane parks' },
      { id: 'd', label: 'Not returning the shopping cart' },
    ],
  },
  {
    id: 'ch-vacation',
    kind: 'CHOICE',
    text: 'Ideal 4-day getaway with friends?',
    options: [
      { id: 'a', label: 'Cozy mountain cabin with a hot tub' },
      { id: 'b', label: 'All-inclusive beach resort' },
      { id: 'c', label: 'Food-crawl city weekend' },
      { id: 'd', label: 'National park camping trip' },
    ],
  },
  {
    id: 'ch-movie-night',
    kind: 'CHOICE',
    text: 'Best crowd-pleasing Friday movie genre?',
    options: [
      { id: 'a', label: 'Clever heist thriller' },
      { id: 'b', label: '2000s nostalgic comedy' },
      { id: 'c', label: 'Big-budget sci-fi action' },
      { id: 'd', label: 'Whodunit murder mystery' },
    ],
  },
  {
    id: 'ch-chore',
    kind: 'CHOICE',
    text: 'Which household chore would you delete from existence?',
    options: [
      { id: 'a', label: 'Doing the dishes' },
      { id: 'b', label: 'Folding and putting away laundry' },
      { id: 'c', label: 'Scrubbing the bathroom' },
      { id: 'd', label: 'Grocery shopping and putting it away' },
    ],
  },
  {
    id: 'ch-season',
    kind: 'CHOICE',
    text: 'Best season of the year—no debating?',
    options: [
      { id: 'a', label: 'Crisp Fall' },
      { id: 'b', label: 'Peak Summer' },
      { id: 'c', label: 'Blooming Spring' },
      { id: 'd', label: 'Cozy Winter' },
    ],
  },
];

export function formatScaleValue(value: number, format: ScaleFormat): string {
  const rounded = Math.round(value);
  if (format === 'CURRENCY') return `$${rounded}`;
  if (format === 'PERCENT') return `${rounded}%`;
  return `${rounded}`;
}

export function formatPromptValue(prompt: GamePrompt, value: number | string): string {
  if (prompt.kind === 'SLIDER') {
    const num = typeof value === 'number' ? value : Number(value);
    return formatScaleValue(num, prompt.format);
  }
  const opt = prompt.options.find((o) => o.id === String(value));
  return opt ? opt.label : String(value);
}

export function buildRound5Prompt(pair: CallbackPair, namedPlayerName: string): SliderPrompt {
  return {
    ...pair.round1,
    id: `${pair.id}-r5`,
    text: pair.round5Template.replace('{PLAYER}', namedPlayerName),
  };
}
