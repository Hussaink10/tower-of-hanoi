# Tower of Hanoi: The 20-Minute Challenge!

A web game that teaches **stacks (LIFO)** and **recursion**. Every peg is a linked-list stack, every move is a `pop()` and a `push()`, and the solution is a recursive function you can watch step by step.

**Live version:** https://hussaink10.github.io/tower-of-hanoi/

Plain HTML, CSS and JavaScript. No frameworks, no libraries, no build step.

## How to run

Open `index.html` in a modern browser (Chrome, Edge, Firefox or Safari).

## How to run the tests

With [Node.js](https://nodejs.org) installed:

```
node tests/run-tests.js
```

Every test prints PASS or FAIL.

## Features

- **Challenge:** 20 minutes that cannot be paused. Clear 3, then 4, then 5 disks and earn ranks S, A, B or C.
- **Secret levels:** Ghost Stack (2 S ranks) and Neighbors Only (3 S ranks).
- **Learning Mode:** step-by-step solution, recursion tree, active call stack and stack operations.
- **Free Play:** 1 to 10 disks, 3 to 6 pegs, Auto-solve, and a comparison of minimum moves.
- **Stack Inspector:** shows the content of each stack and the latest `push` and `pop`.
- **Hint** from any position, **Undo** with a second stack, and logs of valid and invalid moves.
- **Dark and Light themes.**
- **Leaderboard, achievements and sound**, saved only in your browser.

## Assignment requirements

| Requirement | Where it is |
| --- | --- |
| Stack with push, pop, peek (LIFO) | `js/Stack.js`, class `LinkedStack` |
| Game rules using the stack | `js/GameModel.js`, `canMove()` and `move()` |
| Undo | `js/GameModel.js`, `undo()` with the `history` stack |
| Recursion | `js/Solver.js`, `solveHanoi()` |
| Complexity 2^n − 1 | `js/Solver.js` comments, Learning Mode, "Minimum possible moves" |
| Continuous 20-minute timer, 5:00 and 1:00 warnings | `js/Timer.js` |
| Controls: hint, undo, restart, difficulty | `js/main.js` |
| Learning mode | `js/LearningMode.js` |
| Final summary | `js/main.js`, `showSummary()` |
| Responsive UI | `css/style.css` |
| Tests | `tests/run-tests.js` |

## Architecture

**Model** (no screen code)

- `Stack.js`: `Node` and `LinkedStack`. push, pop, peek, isEmpty and size are O(1).
- `GameModel.js`: the pegs (stacks), the rules, moves and undo.
- `Solver.js`: recursive solver and call tree, hint, neighbors solver, Frame-Stewart.
- `Timer.js`: stores `endTime` and computes the remaining time from it.
- `Challenge.js`: levels, ranks, unlocking, score and statistics of one run.
- `Leaderboard.js`: top 10 runs and safe access to `localStorage`.
- `Achievements.js`: listens to game events and decides what was earned.

**View**

- `UI.js`: draws the board, panels, messages and dialogs.
- `LearningMode.js`: the learning screen, with its own board and its own model.
- `Theme.js`: Dark and Light theme, applied before the page is drawn.
- `Sound.js`: short sounds made with the Web Audio API.

**Controller**

- `main.js`: handles clicks, asks the model to change, and tells the view to draw.

## Scoring

Level points (3 disks 100, 4 disks 200, 5 disks 400, Ghost Stack 500, Neighbors Only 600) + 150 per S rank + 1 per second left (only after clearing 3, 4 and 5 disks) − 10 per hint − 5 per undo. The minimum is 0. Replaying a level counts only its best rank.

Press **Shift + P** for presenter tools (used for testing and for the demo video).
