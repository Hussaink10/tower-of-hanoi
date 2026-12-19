/* ============================================================================
 * GameModel.js - the puzzle itself: pegs, rules, moves and undo (MODEL layer)
 * ----------------------------------------------------------------------------
 * This file knows nothing about the screen. It uses two kinds of stacks:
 *   1. pegs[]   one LinkedStack per peg, holding disks
 *   2. history  one LinkedStack of past moves, which makes Undo possible
 * ========================================================================== */

// In the browser LinkedStack is already loaded by a <script> tag.
// In Node (for the tests) we load it with require().
const StackClass = typeof LinkedStack !== "undefined"
  ? LinkedStack
  : require("./Stack.js").LinkedStack;

const PEG_NAMES = ["A", "B", "C", "D", "E", "F"];

class GameModel {
  /**
   * @param numDisks  how many disks start on the first peg
   * @param numPegs   how many pegs (stacks) the board has
   * @param options   adjacentOnly: disks may only move to a neighboring peg
   *                  undoWhenSolved: Learning Mode needs "Previous" at the end
   */
  constructor(numDisks = 3, numPegs = 3, options = {}) {
    this.numDisks = numDisks;
    this.numPegs = numPegs;
    this.adjacentOnly = Boolean(options.adjacentOnly);
    this.undoWhenSolved = Boolean(options.undoWhenSolved);

    this.pegs = [];
    for (let i = 0; i < numPegs; i++) this.pegs.push(new StackClass());

    // Push the largest disk first so it ends at the bottom: n, n-1, ..., 1.
    for (let disk = numDisks; disk >= 1; disk--) this.pegs[0].push(disk);

    this.history = new StackClass();  // second stack: past moves, for Undo
    this.moveCount = 0;
    this.log = [];          // "Move 1: Disk 1 from Peg A to Peg C"
    this.invalidLog = [];   // rejected moves and the reason
    this.lastOps = [];      // stack operations of the latest action
  }

  /**
   * canMove - O(1). Checks the rules using ONLY isEmpty() and peek(),
   * because a stack does not let us look below the top.
   */
  canMove(from, to) {
    const source = this.pegs[from];
    const target = this.pegs[to];

    if (source.isEmpty()) {
      return { ok: false, reason: "Source peg contains no disks." };
    }
    if (from === to) {
      return { ok: false, reason: "Source and target peg are the same." };
    }
    if (!target.isEmpty() && source.peek() > target.peek()) {
      return {
        ok: false,
        reason: `Illegal move: Disk ${source.peek()} cannot be placed on top of smaller Disk ${target.peek()}.`
      };
    }
    if (this.adjacentOnly && Math.abs(from - to) !== 1) {
      return {
        ok: false,
        reason: "Neighbors Only mode: a disk can only move to an adjacent peg."
      };
    }
    return { ok: true, reason: "" };
  }

  /** move - O(1) stack work: one pop, one push, and one push on history. */
  move(from, to) {
    const check = this.canMove(from, to);
    if (!check.ok) {
      // An invalid move is written down but never changes moveCount.
      const route = from === to ? "" : ` to Peg ${PEG_NAMES[to]}`;
      this.invalidLog.push(`Peg ${PEG_NAMES[from]}${route}: ${check.reason}`);
      return check;
    }

    const disk = this.pegs[from].pop();      // take the top disk off
    this.pegs[to].push(disk);                // put it on the other peg
    this.history.push({ disk, from, to });   // remember it for Undo

    this.moveCount++;
    this.log.push(
      `Move ${this.moveCount}: Disk ${disk} from Peg ${PEG_NAMES[from]} to Peg ${PEG_NAMES[to]}`
    );
    this.lastOps = [
      `pop(${PEG_NAMES[from]}) → Disk ${disk}`,
      `push(${PEG_NAMES[to]}, Disk ${disk})`
    ];
    return { ok: true, reason: "", disk, from, to };
  }

  /**
   * undo - O(1). The newest move is on top of the history stack (LIFO), so
   * pop() gives exactly the move we must reverse.
   * Returns the reversed move, or false when there is nothing to undo.
   */
  undo() {
    if (this.history.isEmpty()) return false;
    if (this.isSolved() && !this.undoWhenSolved) return false;

    const last = this.history.pop();
    const disk = this.pegs[last.to].pop();
    this.pegs[last.from].push(disk);

    this.moveCount--;
    this.log.pop();   // remove the last line of the move log
    this.lastOps = [
      `history.pop() → Disk ${disk}, ${PEG_NAMES[last.from]} to ${PEG_NAMES[last.to]}`,
      `pop(${PEG_NAMES[last.to]}) → Disk ${disk}`,
      `push(${PEG_NAMES[last.from]}, Disk ${disk})`
    ];
    return { disk, from: last.to, to: last.from };
  }

  /** isSolved - O(1). All disks are on the last peg. */
  isSolved() {
    return this.pegs[this.numPegs - 1].size() === this.numDisks;
  }

  /** The fewest moves possible for this board. */
  minMoves() {
    if (this.adjacentOnly) return 3 ** this.numDisks - 1;
    if (this.numPegs === 3) return 2 ** this.numDisks - 1;
    const solve = typeof frameStewart !== "undefined"
      ? frameStewart
      : require("./Solver.js").frameStewart;
    return solve(this.numDisks, this.numPegs);
  }

  /** "Peg A (Source)", "Peg B (Spare)", "Peg C (Target)" */
  pegLabel(index) {
    const role = index === 0 ? "Source" : index === this.numPegs - 1 ? "Target" : "Spare";
    return `Peg ${PEG_NAMES[index]} (${role})`;
  }
}

if (typeof module !== "undefined") module.exports = { GameModel, PEG_NAMES };
