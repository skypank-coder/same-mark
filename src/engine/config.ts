/** Chosen on tuning data in research/tune.py, then frozen before the final tests in research/confirm.py. */
export const CONFIG = {
  sharpness: 8,
  prior: 0.05,
  /** Flag when a mark sits this far from the marker's own standard (share of the maximum). */
  minGap: 0.3,
  minEvidence: 0.1,
  minTwin: 0.5,
  /** Of the closest answers, how many must have got a clearly different mark. */
  closest: 5,
  support: 4,
  minAnswers: 6,
  /** Answers this short are only alike if they share a word: "one" and "infinite" are close in meaning space but not in marks. */
  shortWords: 3,
}
