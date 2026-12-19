/* ============================================================================
 * Solver.js - recursion (MODEL layer)
 * ----------------------------------------------------------------------------
 *   solveHanoi       the classic recursive solution + the tree of its calls
 *   nextOptimalMove  the best next move from ANY position (used by Hint)
 *   solveNeighbors   the version where disks only move to a neighboring peg
 *   frameStewart     the minimum number of moves with 4 or more pegs
 * Pegs are numbers here: 0 = A, 1 = B, 2 = C.
 * ========================================================================== */

/**
 * solveHanoi - move n disks from "from" to "to", using "spare".
 *
 * RECURSIVE CASE, to move n disks:
 *   1. move the n-1 smaller disks out of the way, onto the spare peg
 *   2. move disk n (the largest) straight to the target
 *   3. move the n-1 smaller disks from the spare peg onto disk n
 * BASE CASE, n = 1: a single disk can simply be moved. Without this case the
 *   recursion would never stop.
 *
 * COMPLEXITY:  T(n) = 2T(n-1) + 1,  T(1) = 1   gives   T(n) = 2^n - 1
 *   Time is O(2^n). The call stack is only O(n) deep.
 *
 * Returns { moves, callTree }. Every call makes exactly one move itself, so
 * each tree node stores the index of "its" move in moveIndex.
 */
function solveHanoi(n, from = 0, to = 2, spare = 1) {
  const moves = [];
  let nextId = 0;

  function hanoi(n, from, to, spare, depth) {
    const call = { id: nextId++, n, from, to, spare, depth, children: [], moveIndex: -1 };

    if (n === 1) {
      // BASE CASE: one disk, one move, no more recursion.
      call.moveIndex = moves.length;
      moves.push({ disk: 1, from, to });
      return call;
    }

    // RECURSIVE CASE
    call.children.push(hanoi(n - 1, from, spare, to, depth + 1));  // 1. clear the way
    call.moveIndex = moves.length;
    moves.push({ disk: n, from, to });                             // 2. move disk n
    call.children.push(hanoi(n - 1, spare, to, from, depth + 1));  // 3. rebuild on top
    return call;
  }

  if (n < 1) return { moves, callTree: null };
  const callTree = hanoi(n, from, to, spare, 0);
  return { moves, callTree };
}

/**
 * nextOptimalMove - the best next move from ANY legal 3-peg position.
 *
 * Question asked by bring(k, target): "What is the first move needed to get
 * disks 1..k onto the target peg?" We look at disk k, the largest of them:
 *   - Disk k is already on the target: it never has to move again, so ask the
 *     same question for the k-1 smaller disks.
 *   - Disk k is somewhere else: before it can move, all k-1 smaller disks must
 *     be on the THIRD peg. If they are not there yet, their first move is the
 *     answer. If they are, the answer is to move disk k itself.
 *
 * O(n): one recursive call per disk. Returns null if solved or not 3 pegs.
 */
function nextOptimalMove(model) {
  if (model.numPegs !== 3 || model.adjacentOnly) return null;

  // Read-only snapshot: pegOf[disk] = index of the peg holding that disk.
  const pegOf = [];
  model.pegs.forEach((peg, index) => {
    peg.toArray().forEach((disk) => { pegOf[disk] = index; });
  });

  function bring(k, target) {
    if (k === 0) return null;                                // base case: no disks left
    if (pegOf[k] === target) return bring(k - 1, target);    // disk k is already home
    const third = 3 - pegOf[k] - target;                     // indexes 0 + 1 + 2 = 3
    return bring(k - 1, third)                               // smaller disks go first
      || { disk: k, from: pegOf[k], to: target };            // the way is clear
  }

  return bring(model.numDisks, 2);
}

/**
 * solveNeighbors - only moves between neighbors are allowed (A-B and B-C).
 * "from" and "to" are the two outer pegs and "via" is the middle peg.
 *
 * The largest disk needs TWO moves (from -> via -> to), and the smaller disks
 * must get out of its way each time, so they are moved three times:
 *   T(n) = 3T(n-1) + 2,  T(0) = 0   gives   T(n) = 3^n - 1
 */
function solveNeighbors(n, from = 0, to = 2, via = 1) {
  if (n === 0) return [];                        // base case: nothing to move
  return [
    ...solveNeighbors(n - 1, from, to, via),     // smaller disks to the far side
    { disk: n, from, to: via },                  // disk n: first half
    ...solveNeighbors(n - 1, to, from, via),     // smaller disks back again
    { disk: n, from: via, to },                  // disk n: second half
    ...solveNeighbors(n - 1, from, to, via)      // smaller disks on top of disk n
  ];
}

/**
 * frameStewart - minimum moves for n disks and k pegs (k >= 3).
 *   FS(n, k) = min over t of  2 * FS(t, k) + FS(n - t, k - 1)
 * Park the t smallest disks on a spare peg using all k pegs, move the other
 * n-t disks with the k-1 pegs that are left, then bring the t disks back.
 *
 * This is dynamic programming: "memo" stores every answer, so each (n, k) is
 * computed only once. Proven optimal for 4 pegs; for 5 or more pegs it is
 * still a conjecture (the best known, but not proven).
 */
function frameStewart(n, pegs, memo = new Map()) {
  if (n === 0) return 0;
  if (n === 1) return 1;
  if (pegs === 3) return 2 ** n - 1;

  const key = `${n},${pegs}`;
  if (memo.has(key)) return memo.get(key);

  let best = Infinity;
  for (let t = 1; t < n; t++) {
    best = Math.min(best, 2 * frameStewart(t, pegs, memo) + frameStewart(n - t, pegs - 1, memo));
  }
  memo.set(key, best);
  return best;
}

if (typeof module !== "undefined") {
  module.exports = { solveHanoi, nextOptimalMove, solveNeighbors, frameStewart };
}
