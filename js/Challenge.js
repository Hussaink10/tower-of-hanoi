/* ============================================================================
 * Challenge.js - levels, ranks, unlocking and the statistics of one run
 * ----------------------------------------------------------------------------
 * Pure rules with no screen code (MODEL layer), so Node can test them.
 * ========================================================================== */

const LEVELS = [
  { id: "d3", name: "3 Disks", disks: 3, par: 45, points: 100 },
  { id: "d4", name: "4 Disks", disks: 4, par: 90, points: 200, needsClear: "d3" },
  { id: "d5", name: "5 Disks", disks: 5, par: 180, points: 400, needsClear: "d4" },
  {
    id: "ghost", name: "Ghost Stack", disks: 4, par: 150, points: 500,
    needsS: 2, secret: true, ghost: true,
    banner: "A stack only lets you peek() at the top. Remember the rest!",
    concept: "A real stack hides everything below the top. In this level you see only what peek() returns; the disks below become grey “?” shapes. 4 disks, minimum 15 moves, no hints."
  },
  {
    id: "neighbors", name: "Neighbors Only", disks: 3, par: 120, points: 600,
    needsS: 3, secret: true, adjacentOnly: true,
    banner: "Neighbors Only: A ↔ B and B ↔ C. No jumping from A to C!",
    concept: "Disks may only move to an adjacent peg. This one extra rule changes the recurrence to T(n) = 3T(n−1) + 2, so the minimum grows from 2^n − 1 to 3^n − 1. For 3 disks that is 26 moves instead of 7. No hints."
  }
];

const RANK_ORDER = ["C", "B", "A", "S"];   // worst to best

function getLevel(id) {
  return LEVELS.find((level) => level.id === id);
}

function optimalMoves(level) {
  return (level.adjacentOnly ? 3 : 2) ** level.disks - 1;
}

/** S = perfect and fast with no help. A and B allow 25% and 50% extra moves. */
function computeRank(level, { moves, hints, undos, seconds }) {
  const optimal = optimalMoves(level);
  if (moves === optimal && hints === 0 && undos === 0 && seconds <= level.par) return "S";
  if (moves <= 1.25 * optimal) return "A";
  if (moves <= 1.5 * optimal) return "B";
  return "C";
}

/** Everything that happens between "Start Challenge" and the final summary. */
class ChallengeSession {
  constructor() {
    this.puzzlesCompleted = 0;
    this.totalMoves = 0;        // valid moves, over all puzzles
    this.hintsUsed = 0;
    this.undosUsed = 0;
    this.bestRanks = {};        // level id -> best rank. Replays never count twice.
    this.clearedNoHints = new Set();
    this.highestPlayed = 0;     // index in LEVELS
    this.unlockAll = false;     // presenter tool
  }

  get levelsCleared() {
    return LEVELS.filter((level) => this.bestRanks[level.id]);
  }

  get sRanks() {
    return Object.values(this.bestRanks).filter((rank) => rank === "S").length;
  }

  isUnlocked(level) {
    if (this.unlockAll) return true;
    if (level.needsClear) return Boolean(this.bestRanks[level.needsClear]);
    if (level.needsS) return this.sRanks >= level.needsS;
    return true;
  }

  /** Records a solved puzzle. Returns its rank and any newly unlocked levels. */
  completePuzzle(level, result) {
    const lockedBefore = LEVELS.filter((l) => !this.isUnlocked(l));
    const rank = computeRank(level, result);
    const oldRank = this.bestRanks[level.id];

    this.puzzlesCompleted++;
    if (!oldRank || RANK_ORDER.indexOf(rank) > RANK_ORDER.indexOf(oldRank)) {
      this.bestRanks[level.id] = rank;
    }
    if (result.hints === 0) this.clearedNoHints.add(level.id);

    return { rank, unlocked: lockedBefore.filter((l) => this.isUnlocked(l)) };
  }

  /** True when 3, 4 and 5 disks are all cleared (secret levels are extra). */
  get mainLevelsCleared() {
    return LEVELS.every((level) => level.secret || this.bestRanks[level.id]);
  }

  /**
   * 1 point per second left, but only after clearing 3, 4 and 5 disks.
   * Otherwise "Start" then "Finish" would score about 1200 for doing nothing.
   */
  timeBonus(secondsLeft) {
    return this.mainLevelsCleared ? Math.floor(secondsLeft) : 0;
  }

  /**
   * Level points + 150 per S rank + time bonus
   * - 10 per hint - 5 per undo. Never below 0.
   */
  score(secondsLeft) {
    const levelPoints = this.levelsCleared.reduce((sum, level) => sum + level.points, 0);
    return Math.max(0, levelPoints + 150 * this.sRanks + this.timeBonus(secondsLeft)
      - 10 * this.hintsUsed - 5 * this.undosUsed);
  }
}

if (typeof module !== "undefined") {
  module.exports = { LEVELS, getLevel, optimalMoves, computeRank, ChallengeSession };
}
