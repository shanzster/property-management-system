/**
 * Content pillars per home: the 4P framework from the Altitude 22 content
 * strategy (sheet "4P framework" in the monthly calendar workbook). A post's
 * pillar is `brief.fourP` when it came from the sheet; the Campaigns page
 * counts posts per pillar against the weekly mix.
 */
export const PILLARS = {
  a22: [
    {
      id: 'PERSON',
      label: 'Person',
      tone: 'pink',
      job: 'Recognition and follows',
      about: 'Makes someone feel seen. Identity-first rather than feature-first: the type of traveller, not the room. The unpaid travel coordinator, the one who never leaves the sauna, the cousin who finds the arcade.',
      perWeek: 2,
    },
    {
      id: 'PLACE',
      label: 'Place',
      tone: 'blue',
      job: 'Desire and saves',
      about: 'Shows what it actually feels like to stay here. Not "here\'s the game room" but what happens when the cousins find it at 11pm.',
      perWeek: 2,
    },
    {
      id: 'PHILOSOPHY',
      label: 'Philosophy',
      tone: 'green',
      job: 'Trust and positioning',
      about: 'Explains why the house is built this way and why it works for every generation. Strongest as talking-head or interview content rather than b-roll with text.',
      perWeek: 1,
    },
    {
      id: 'PARTICIPATION',
      label: 'Participation',
      tone: 'yellow',
      job: 'Momentum and shareability',
      about: 'Invites someone to step into the trip mentally and bring somebody with them. Tags, sends, this-or-that, "would your group survive".',
      perWeek: 1,
    },
  ],
  samaya: [],
  brand: [],
};

export const PILLAR = Object.fromEntries(Object.values(PILLARS).flat().map((p) => [p.id, p]));

/** The pillars a home posts against (A22 for brand posts too, until Samaya has its own). */
export const pillarsFor = (propertyId) => (PILLARS[propertyId]?.length ? PILLARS[propertyId] : PILLARS.a22);

/** Hook types from the strategy, in the order the sheet lists them. */
export const HOOK_TYPES = [
  { id: 'Curiosity', trigger: 'Information gap', objective: 'Awareness' },
  { id: 'Pain point', trigger: 'Problem recognition', objective: 'Conversion' },
  { id: 'Benefit-driven', trigger: 'Reward anticipation', objective: 'Conversion' },
  { id: 'Contrarian', trigger: 'Cognitive dissonance', objective: 'Awareness' },
  { id: 'Social proof', trigger: 'Social validation', objective: 'Conversion' },
  { id: 'Storytelling', trigger: 'Emotional investment', objective: 'Engagement' },
  { id: 'Question', trigger: 'Active participation', objective: 'Engagement' },
  { id: 'Listicle', trigger: 'Cognitive ease', objective: 'Education' },
  { id: 'Urgency and scarcity', trigger: 'Loss aversion', objective: 'Conversion' },
  { id: 'Identity-based', trigger: 'Self-identification', objective: 'Engagement' },
  { id: 'Pattern interrupt', trigger: 'Novelty and attention', objective: 'Awareness' },
  { id: 'Demonstration', trigger: 'Visual evidence', objective: 'Consideration' },
];

export const OBJECTIVES = ['Awareness', 'Consideration', 'Conversion', 'Engagement', 'Education'];

/** The pillar a post follows: chosen in the editor (`pillar`), or the sheet's 4P column for imported posts. */
export const pillarOf = (post) => post?.pillar ?? post?.brief?.fourP ?? null;
