/* ============================================================================
 * Achievements.js - small rewards, each linked to a data-structure idea
 * ----------------------------------------------------------------------------
 * main.js announces events ("solved", "undo", ...). This file listens and
 * decides which achievement was earned. It never changes the game.
 * ========================================================================== */

const ACHIEVEMENTS = [
  { id: "perfect", name: "Perfect Stack", text: "Solve a puzzle in exactly 2^n − 1 moves. You matched the theoretical minimum." },
  { id: "lifo", name: "Pure LIFO", text: "Clear a level with zero invalid moves. Every pop came from the top of the stack." },
  { id: "nohints", name: "No Hints Needed", text: "Clear 3, 4 and 5 disks without hints. You ran the recursion in your own head." },
  { id: "undo", name: "Undo Master", text: "Use Undo 10 times in one run. Undo is a second stack: history.pop()." },
  { id: "explorer", name: "Recursion Explorer", text: "Watch the full 3-disk autoplay in Learning Mode. You saw every call of hanoi(3)." },
  { id: "peek", name: "Peek Only", text: "Clear Ghost Stack. You solved it seeing only peek()." },
  { id: "neighborly", name: "Neighborly", text: "Clear Neighbors Only in 26 moves. 3^n − 1 achieved." },
  { id: "exponential", name: "Exponential Explorer", text: "Solve 6 or more disks in Free Play. Each extra disk doubles the work: O(2^n)." },
  { id: "speed", name: "Speedrunner", text: "Clear 5 disks with an S rank. 31 perfect pushes and pops at full speed." },
  { id: "clock", name: "Beat the Clock", text: "Clear 3, 4 and 5 disks and finish with 5 or more minutes left. 7 + 15 + 31 moves is all you need." }
];

const MAIN_LEVELS = ["d3", "d4", "d5"];

class Achievements {
  /** onEarn(achievement) is called once for every new achievement. */
  constructor(storage, onEarn) {
    this.storage = storage;
    this.onEarn = onEarn;
    this.key = "hanoi-achievements";
    const saved = storage.read(this.key, []);
    this.earned = new Set(Array.isArray(saved) ? saved : []);
  }

  has(id) {
    return this.earned.has(id);
  }

  earnIf(condition, id) {
    if (!condition || this.earned.has(id)) return;
    this.earned.add(id);
    this.storage.write(this.key, [...this.earned]);
    this.onEarn(ACHIEVEMENTS.find((a) => a.id === id));
  }

  handle(event, data) {
    if (event === "solved") this.checkSolved(data);
    if (event === "undo") this.earnIf(data.session.undosUsed >= 10, "undo");
    if (event === "walkthrough") this.earnIf(data.numDisks === 3, "explorer");
    if (event === "finished") {
      const cleared = MAIN_LEVELS.every((id) => data.session.bestRanks[id]);
      this.earnIf(cleared && data.secondsLeft >= 300, "clock");
    }
  }

  checkSolved({ game, result, outcome, session }) {
    if (game.autoSolved) return;   // the computer solved it, not the player
    const { model, level } = game;
    const classic = model.numPegs === 3 && !model.adjacentOnly;

    this.earnIf(classic && result.moves === 2 ** model.numDisks - 1, "perfect");
    this.earnIf(!level && model.numDisks >= 6, "exponential");
    if (!level) return;            // the rest is only for challenge levels

    this.earnIf(model.invalidLog.length === 0, "lifo");
    this.earnIf(MAIN_LEVELS.every((id) => session.clearedNoHints.has(id)), "nohints");
    this.earnIf(level.id === "ghost", "peek");
    this.earnIf(level.id === "neighbors" && result.moves === 26, "neighborly");
    this.earnIf(level.id === "d5" && outcome.rank === "S", "speed");
  }
}

if (typeof module !== "undefined") module.exports = { Achievements, ACHIEVEMENTS };
