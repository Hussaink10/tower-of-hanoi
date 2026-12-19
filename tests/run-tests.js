/* Run with:  node tests/run-tests.js
 * A tiny test runner with no libraries. Prints PASS or FAIL for every test. */
const assert = require("assert");
const { LinkedStack } = require("../js/Stack.js");
const { GameModel } = require("../js/GameModel.js");
const { solveHanoi, nextOptimalMove, solveNeighbors, frameStewart } = require("../js/Solver.js");
const { ChallengeTimer, formatTime } = require("../js/Timer.js");
const { getLevel, computeRank, ChallengeSession } = require("../js/Challenge.js");
const { Leaderboard } = require("../js/Leaderboard.js");
const { Achievements } = require("../js/Achievements.js");

let passed = 0;
let failed = 0;
function test(name, body) {
  try {
    body();
    passed++;
    console.log(`PASS  ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n      ${error.message}`);
  }
}
const same = assert.deepStrictEqual;
const snapshot = (model) => model.pegs.map((peg) => peg.toArray());

/** Builds a model in a chosen position: position[disk - 1] = peg index. */
function modelAt(position) {
  const model = new GameModel(position.length);
  while (!model.pegs[0].isEmpty()) model.pegs[0].pop();
  for (let disk = position.length; disk >= 1; disk--) model.pegs[position[disk - 1]].push(disk);
  return model;
}

/** Follows the hints until there are none left. */
function followHints(model) {
  let hint = nextOptimalMove(model);
  while (hint) {
    assert(model.move(hint.from, hint.to).ok);
    hint = nextOptimalMove(model);
  }
}

console.log("\n--- Stack ---");
test("New stack is empty: isEmpty() true, size() 0, peek() null", () => {
  const s = new LinkedStack();
  same([s.isEmpty(), s.size(), s.peek()], [true, 0, null]);
});
test("push/peek/size: peek shows the last push and removes nothing", () => {
  const s = new LinkedStack();
  s.push(3); s.push(2);
  same([s.peek(), s.peek(), s.size(), s.isEmpty()], [2, 2, 2, false]);
});
test("pop returns values in LIFO order", () => {
  const s = new LinkedStack();
  [1, 2, 3].forEach((v) => s.push(v));
  same([s.pop(), s.pop(), s.pop(), s.isEmpty()], [3, 2, 1, true]);
});
test("pop on an empty stack throws the underflow error", () => {
  assert.throws(() => new LinkedStack().pop(),
    { message: "Stack underflow: cannot pop from an empty stack." });
});
test("toArray lists bottom to top and does not change the stack", () => {
  const s = new LinkedStack();
  [3, 2, 1].forEach((v) => s.push(v));
  same([s.toArray(), s.size(), s.peek()], [[3, 2, 1], 3, 1]);
});
test("push/pop are O(1): only the top pointer changes, no shifting", () => {
  const s = new LinkedStack();
  s.push(1);
  const oldTop = s.top;
  s.push(2);
  assert.strictEqual(s.top.next, oldTop);
  s.pop();
  assert.strictEqual(s.top, oldTop);
});

console.log("\n--- GameModel ---");
test("Initial state: 3 disks on Peg A, B and C empty, 0 moves", () => {
  const g = new GameModel();
  same([snapshot(g), g.moveCount, g.minMoves()], [[[3, 2, 1], [], []], 0, 7]);
});
test("A valid move pops, pushes, counts and logs", () => {
  const g = new GameModel();
  assert(g.move(0, 2).ok);
  same([snapshot(g), g.moveCount, g.log, g.lastOps], [[[3, 2], [], [1]], 1,
    ["Move 1: Disk 1 from Peg A to Peg C"], ["pop(A) → Disk 1", "push(C, Disk 1)"]]);
});
test("Empty source is rejected with the exact message", () => {
  same(new GameModel().move(1, 2).reason, "Source peg contains no disks.");
});
test("Same peg is rejected with the exact message", () => {
  same(new GameModel().move(0, 0).reason, "Source and target peg are the same.");
});
test("Larger on smaller is rejected with the exact message", () => {
  const g = new GameModel();
  g.move(0, 2);
  same(g.move(0, 2).reason, "Illegal move: Disk 2 cannot be placed on top of smaller Disk 1.");
});
test("An invalid move changes no disk and no counter, but is logged", () => {
  const g = new GameModel();
  g.move(0, 2);
  const before = snapshot(g);
  g.move(0, 2);
  same([snapshot(g), g.moveCount, g.log.length, g.invalidLog.length], [before, 1, 1, 1]);
});
test("Undo after 5 moves restores the state after move 4, counter 5 to 4", () => {
  const g = new GameModel();
  const { moves } = solveHanoi(3);
  moves.slice(0, 4).forEach((m) => g.move(m.from, m.to));
  const afterFour = snapshot(g);
  g.move(moves[4].from, moves[4].to);
  same(g.moveCount, 5);
  assert(g.undo());
  same([snapshot(g), g.moveCount, g.log.length], [afterFour, 4, 4]);
});
test("Undo with no history returns false", () => {
  same(new GameModel().undo(), false);
});
test("isSolved is true only after the final move, then undo is refused", () => {
  const g = new GameModel();
  solveHanoi(3).moves.forEach((m) => { assert(!g.isSolved()); g.move(m.from, m.to); });
  same([g.isSolved(), g.undo(), g.moveCount], [true, false, 7]);
});
test("Neighbors Only rejects A to C with the exact message", () => {
  same(new GameModel(3, 3, { adjacentOnly: true }).move(0, 2).reason,
    "Neighbors Only mode: a disk can only move to an adjacent peg.");
});

console.log("\n--- Solver (recursion) ---");
test("3, 4 and 5 disks take 7, 15 and 31 moves (2^n - 1)", () => {
  same([3, 4, 5].map((n) => solveHanoi(n).moves.length), [7, 15, 31]);
});
test("3 disks give exactly the 7 required steps", () => {
  same(solveHanoi(3).moves.map((m) => `${m.disk}${"ABC"[m.from]}${"ABC"[m.to]}`),
    ["1AC", "2AB", "1CB", "3AC", "1BA", "2BC", "1AC"]);
});
test("The call tree for 3 disks has 7 calls, depth 3, one move per call", () => {
  const all = [];
  (function walk(c) { all.push(c); c.children.forEach(walk); })(solveHanoi(3).callTree);
  same([all.length, Math.max(...all.map((c) => c.depth)) + 1], [7, 3]);
  same(all.map((c) => c.moveIndex).sort(), [0, 1, 2, 3, 4, 5, 6]);
});
test("nextOptimalMove from the start solves 3, 4 and 5 disks in 2^n - 1", () => {
  [3, 4, 5].forEach((n) => {
    const g = new GameModel(n);
    followHints(g);
    same([g.isSolved(), g.moveCount], [true, 2 ** n - 1]);
  });
});
test("nextOptimalMove solves a scrambled position", () => {
  const g = modelAt([1, 0, 2, 1]);
  followHints(g);
  assert(g.isSolved());
});
test("nextOptimalMove is optimal from all 81 positions of 4 disks (BFS check)", () => {
  // Breadth-first search from the goal gives the true shortest distances.
  const distance = new Map([["2222", 0]]);
  const queue = ["2222"];
  while (queue.length) {
    const key = queue.shift();
    for (let from = 0; from < 3; from++) {
      for (let to = 0; to < 3; to++) {
        const result = modelAt([...key].map(Number)).move(from, to);
        if (!result.ok) continue;
        const next = [...key];
        next[result.disk - 1] = to;
        if (distance.has(next.join(""))) continue;
        distance.set(next.join(""), distance.get(key) + 1);
        queue.push(next.join(""));
      }
    }
  }
  same(distance.size, 81);
  for (const [key, best] of distance) {
    const g = modelAt([...key].map(Number));
    followHints(g);
    same([g.isSolved(), g.moveCount], [true, best]);
  }
});
test("Neighbors solver: 26 legal moves solve 3 disks (3^n - 1)", () => {
  const g = new GameModel(3, 3, { adjacentOnly: true });
  solveNeighbors(3).forEach((m) => assert(g.move(m.from, m.to).ok));
  same([g.isSolved(), g.moveCount, g.minMoves()], [true, 26, 26]);
});
test("Frame-Stewart: 4 disks on 4 pegs = 9, 8 disks on 4 pegs = 33", () => {
  same([frameStewart(4, 4), frameStewart(8, 4), new GameModel(4, 4).minMoves()], [9, 33, 9]);
});

console.log("\n--- Timer, ranks and leaderboard ---");
test("Timer warns once at 5:00 and once at 1:00, then expires once", () => {
  const realNow = Date.now;
  let now = 1000;
  Date.now = () => now;
  try {
    const events = [];
    const t = new ChallengeTimer({
      onFiveMinutes: () => events.push("five"),
      onOneMinute: () => events.push("one"),
      onExpire: () => events.push("expire")
    });
    t.start();
    same(formatTime(t.remainingMs()), "20:00");
    for (let s = 0; s < 1300; s++) { now += 1000; t.tick(); }
    same([events, t.isRunning()], [["five", "one", "expire"], false]);
  } finally { Date.now = realNow; }
});
test("Timer has no pause or resume method", () => {
  const names = Object.getOwnPropertyNames(ChallengeTimer.prototype);
  same(names.filter((n) => /pause|resume/i.test(n)), []);
});
test("Ranks: S, A, B and C limits for 3 disks", () => {
  const rank = (moves, hints = 0, undos = 0, seconds = 45) =>
    computeRank(getLevel("d3"), { moves, hints, undos, seconds });
  same([rank(7), rank(7, 1), rank(7, 0, 1), rank(7, 0, 0, 46), rank(8), rank(10), rank(11)],
    ["S", "A", "A", "A", "A", "B", "C"]);
});
test("Levels unlock in order; 2 S opens Ghost Stack, 3 S opens Neighbors", () => {
  const s = new ChallengeSession();
  const perfect = (moves) => ({ moves, hints: 0, undos: 0, seconds: 1 });
  const ids = (r) => r.unlocked.map((l) => l.id);
  same(ids(s.completePuzzle(getLevel("d3"), perfect(7))), ["d4"]);
  same(ids(s.completePuzzle(getLevel("d4"), perfect(15))), ["d5", "ghost"]);
  same(ids(s.completePuzzle(getLevel("d5"), perfect(31))), ["neighbors"]);
});
test("Replaying a level gives no extra points or S ranks", () => {
  const s = new ChallengeSession();
  for (let i = 0; i < 5; i++) {
    s.completePuzzle(getLevel("d3"), { moves: 7, hints: 0, undos: 0, seconds: 1 });
  }
  same([s.puzzlesCompleted, s.sRanks, s.score(0)], [5, 1, 250]);
});
test("Score: points + S bonus + time bonus - hints - undos, never below 0", () => {
  const s = new ChallengeSession();
  s.hintsUsed = 2; s.undosUsed = 1;
  same(s.score(0), 0);
  s.completePuzzle(getLevel("d3"), { moves: 7, hints: 0, undos: 0, seconds: 1 });
  s.completePuzzle(getLevel("d4"), { moves: 15, hints: 0, undos: 0, seconds: 1 });
  s.completePuzzle(getLevel("d5"), { moves: 31, hints: 0, undos: 0, seconds: 1 });
  same(s.score(60.9), 700 + 3 * 150 + 60 - 20 - 5);
});
test("No time bonus until 3, 4 and 5 disks are cleared", () => {
  const s = new ChallengeSession();
  same(s.score(1199), 0);
  s.completePuzzle(getLevel("d3"), { moves: 7, hints: 0, undos: 0, seconds: 1 });
  same(s.score(1199), 250);
});
test("Leaderboard sorts by score and keeps only the top 10", () => {
  const data = {};
  const board = new Leaderboard({
    read: (k, f) => data[k] || f, write: (k, v) => { data[k] = v; }
  });
  for (let i = 1; i <= 12; i++) board.add({ name: `P${i}`, score: i * 10 });
  same([board.entries().length, board.entries()[0].score, board.entries()[9].score], [10, 120, 30]);
  same(board.add({ name: "low", score: 1 }), 0);
});

test("Achievements: earned once, and never for an auto-solved puzzle", () => {
  const earned = [];
  const a = new Achievements({ read: (k, f) => f, write() {} }, (x) => earned.push(x.id));
  const model = new GameModel(6);
  const data = { game: { model, level: null }, result: { moves: 63 }, outcome: {} };
  a.handle("solved", { ...data, game: { model, level: null, autoSolved: true } });
  same(earned, []);
  a.handle("solved", data);
  a.handle("solved", data);
  same(earned, ["perfect", "exponential"]);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
