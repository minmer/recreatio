/**
 * 2026-12-26 — EVERY NUMBER OF THE CONTROL ROOM IN ONE PLACE (documentation/CANTORIUM.md "Control room"). The reaction window, the
 * limits of questions and rounds and the 400 ms of the alignment check are the owner's starting values; the others were set where the
 * checks (`scripts/cantorium/regie.mjs`) showed them to hold. Points are the 0..100 of `dsp/takes.ts`. Pure constants.
 */
export const REGIE = {
  /** A gentle correction moves a note at most this far (cents), a level edit this far (dB). Beyond: another take, or sing again. */
  gentleCents: 35,
  gentleDb: 3,
  /** What correcting a note by `gentleCents` costs, points: a phrase corrected note by note is dearer than one clean patch from another
   *  take (the order of repair: another take first, then a correction). */
  editCost: 12,

  /** One more change of take, points; a phrase away from the base take, points; the tone of another take, points per unit. */
  switchCost: 4,
  awayCost: 1.5,
  toneCost: 4,
  /** What a cut costs by its place: silence, the gap before a stop, beside a breath, a noisy consonant, any other. */
  cutPlace: { silence: 0, stop: 1, breath: 2, noisy: 3, other: 8 },
  /** Cutting a breath in two, or keeping two breaths. */
  breathCost: 6,

  /** The alignment check: a note this far off (ms) is far; a take with this share of far or unsure notes is not scored. */
  farMs: 400,
  unsureBelow: 0.35,
  mismatchShare: 0.4,
  mismatchNotes: 4,

  /** Confidence = margin / (margin + this). High from `sure` on: decided silently. */
  marginHalf: 6,
  sure: 0.5,
  /** From how many times the smallest nameable fault a fault shared by all takes makes a middling phrase one to sing again. */
  clearFault: 2,
  /** A phrase under this value in every take is weak; a take over `good` in a phrase is a good take of it. */
  weak: 62,
  good: 78,
  /** Good takes per section: enough from … to. */
  enough: [4, 8],

  /** Places (`places.ts`): how long one is (s), the length aimed at, what a border costs by what stands there, and how far from the
   *  singer's own border the word it belongs to may begin in another voice (s). */
  placeS: [3, 8],
  placeIdealS: 5.5,
  placePrice: { mark: 0, sentence: 0.3, comma: 0.8, long: 2, word: 4 },
  borderReachS: 1,
  /** The piece a card plays (`window.ts`): no longer than this with its pause, no shorter than that, the pause between two times (s). */
  loopMaxS: 4,
  loopMinS: 1.5,
  loopPauseS: 0.5,

  /** Marks: the window back from the press (s), the reaction time before anything was learned, its spread (of the logarithm). */
  lookBack: [0.2, 2.5],
  reactionS: 0.8,
  reactionSpread: 0.5,
  /** A note without a finding still counts this much. */
  baseSuspicion: 0.06,

  /** So many questions about corrections per voice (as sung or corrected, light or full); then what was learned decides. */
  editQuestions: 4,
  /** Questions: in one sitting, rounds per place, the least difference one can hear (JND units, `questions.ts`). */
  sitting: 12,
  rounds: 3,
  audible: 1,
  /** Both versions within this much of each other (dB). */
  loudnessDb: 0.5,

  /** Retakes: rounds by default, rounds without progress before a break, margins and pause (s), points that count as better. */
  retakeRounds: 3,
  stuckRounds: 6,
  marginS: 0.35,
  pauseS: 1.5,
  better: 4,
  clearlyGood: 88,
  /** Weak phrases closer than this (s) are sung together, up to this length (s). */
  joinGapS: 2.5,
  joinMaxS: 20,
  /** Tone distance from which a new recording does not fit the old session. */
  toneApart: 1.1,

  /** Learning: the pull towards the defaults, points per unit of preference, the least shift worth saying. */
  pull: 8,
  pointsPerLogit: 8,
  sayFrom: 0.5,
  /** Answers and confirmed reaction times the profile keeps (the newest). */
  answersKept: 300,
  reactionsKept: 40,

  /** Steps kept by Undo. */
  undo: 25
} as const;
