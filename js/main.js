/* ============================================================================
 * main.js - connects the model and the view (CONTROLLER layer)
 * ----------------------------------------------------------------------------
 * Click on a peg -> main.js asks GameModel to move -> UI.js draws the result.
 * It also runs the challenge: start, levels, victory, time's up and summary.
 * ========================================================================== */

/* ---------- State ---------- */
const app = {
  mode: "challenge",     // which screen is open
  phase: "idle",         // "idle" -> "running" -> "over" -> back to "idle"
  session: new ChallengeSession(),
  games: {},             // one game per playing mode, see newGame()
  selected: null,        // index of the picked-up peg, or null
  busy: false,           // true while a disk is moving: input is locked
  autoRun: null          // the running Auto-solve in Free Play, or null
};

/** A game is one attempt at one puzzle: the model plus its counters. */
function newGame(model, level = null) {
  return { model, level, hints: 0, undos: 0, startedAt: Date.now() };
}

function newLevelGame(level) {
  return newGame(new GameModel(level.disks, 3, { adjacentOnly: level.adjacentOnly }), level);
}

const currentGame = () => app.games[app.mode];

/* ---------- Events: other files can listen to what happens in the game ---------- */
const listeners = [];
function emit(event, data = {}) {
  listeners.forEach((listener) => listener(event, data));
}

/* ---------- Objects ---------- */
const board = new BoardView(byId("board"), onPegClick);
const leaderboard = new Leaderboard();
const sound = new SoundPlayer(SafeStorage);
const achievements = new Achievements(SafeStorage, (achievement) => {
  toast(`Achievement unlocked! ${achievement.name}`, "achievement", 5000);
  sound.play("achievement");
});
listeners.push((event, data) => sound.handle(event, data));
listeners.push((event, data) => achievements.handle(event, data));

const learning = new LearningMode({
  onFullAutoplay: (numDisks) => emit("walkthrough", { numDisks })
});
const timer = new ChallengeTimer({
  onTick: renderTimer,
  onFiveMinutes: () => {
    showBanner("5 minutes remaining!", "warn");
    emit("fiveMinutes");
  },
  onOneMinute: () => {
    showBanner("1 minute remaining!", "urgent", 10000);
    emit("oneMinute");
  },
  onExpire: timeIsUp
});

/* ============================================================================
 * Playing
 * ========================================================================== */

/** Every player action asks this first. */
function canPlay() {
  timer.tick();   // if the time just ran out, lock before accepting the action
  if (app.phase === "over" || app.busy || app.autoRun) return false;
  if (app.mode === "challenge" && app.phase === "idle") {
    toast("Press “Start Challenge” to begin.");
    return false;
  }
  return !currentGame().model.isSolved();
}

function onPegClick(index) {
  if (!canPlay()) return;
  const { model } = currentGame();
  board.highlight();   // remove an old hint

  if (app.selected === null) {
    if (model.pegs[index].isEmpty()) {
      // Moving from an empty peg is an invalid move; let the model explain it.
      return rejectMove(index, index);
    }
    app.selected = index;
    emit("select");
    renderBoard();
  } else if (app.selected === index) {
    app.selected = null;   // the same peg again: put the disk back
    renderBoard();
  } else {
    const from = app.selected;
    app.selected = null;
    tryMove(from, index);
  }
}

function tryMove(from, to) {
  const game = currentGame();
  const result = game.model.move(from, to);
  if (!result.ok) return showRejected(result.reason, to);

  if (app.mode === "challenge") app.session.totalMoves++;
  emit("drop");
  // The result is recorded now, before the animation, so a puzzle solved in
  // the last moment before 00:00 still counts.
  const solved = game.model.isSolved() ? recordSolved(game) : null;
  animateThen(game, from, to, () => { if (solved) showVictory(game, solved); });
}

function rejectMove(from, to) {
  showRejected(currentGame().model.move(from, to).reason, to);
}

function showRejected(reason, peg) {
  toast(reason, "error");
  emit("invalid");
  render();
  board.shake(peg);
}

/** Shows the disk moving while input is locked, then calls "done". */
async function animateThen(game, from, to, done = () => {}, ms = MOVE_MS) {
  app.busy = true;
  const moving = board.showMove(game.model, from, to, ms, boardOptions());
  renderPanels();
  await moving;
  app.busy = false;
  if (app.phase === "over" || currentGame() !== game) return;   // time ran out
  renderPanels();
  done();
}

function useHint() {
  if (!canPlay()) return;
  const game = currentGame();
  if (game.model.numPegs > 3) {
    return toast("Hint is available for 3 pegs. With 4+ pegs the optimal solution is the Frame-Stewart problem.", "info", 6000);
  }
  if (game.model.adjacentOnly) {
    return toast("Hint is not available in Neighbors Only. Try Auto-solve to watch the recursion.", "info", 6000);
  }
  const hint = nextOptimalMove(game.model);
  if (!hint) return;
  game.hints++;
  if (app.mode === "challenge") app.session.hintsUsed++;
  app.selected = null;
  render();
  board.highlight(hint.from, hint.to);
  toast(`Hint: Move Disk ${hint.disk} from Peg ${PEG_NAMES[hint.from]} to Peg ${PEG_NAMES[hint.to]}`, "info", 5000);
  emit("hint");
}

function useUndo() {
  if (!canPlay()) return;
  const game = currentGame();
  const undone = game.model.undo();
  if (!undone) return;
  game.undos++;
  if (app.mode === "challenge") app.session.undosUsed++;
  app.selected = null;
  board.highlight();
  emit("undo", { session: app.session });
  animateThen(game, undone.from, undone.to);
}

/** A new attempt at the same puzzle. The global timer is not touched. */
function restartPuzzle() {
  timer.tick();
  if (app.phase === "over" || (app.busy && !app.autoRun)) return;
  app.autoRun = null;
  const { level, model } = currentGame();
  if (level) loadLevel(level);
  else loadFreeGame(model.numDisks, model.numPegs, model.adjacentOnly);
}

/* ============================================================================
 * Free Play: 1-10 disks and 3-6 pegs, using the same GameModel and stacks
 * ========================================================================== */

function newFreeGame(disks, pegs, adjacentOnly) {
  return newGame(new GameModel(disks, pegs, { adjacentOnly }));
}

function loadFreeGame(disks, pegs, adjacentOnly) {
  app.games.free = newFreeGame(disks, pegs, adjacentOnly);
  app.selected = null;
  render();
  board.highlight();
}

function readFreeSettings() {
  const pegs = Number(byId("free-pegs").value);
  return {
    disks: Number(byId("free-disks").value),
    pegs,
    adjacentOnly: pegs === 3 && byId("free-neighbors").checked
  };
}

function applyFreeSettings() {
  timer.tick();
  if (app.phase === "over" || (app.busy && !app.autoRun)) return;
  app.autoRun = null;
  const { disks, pegs, adjacentOnly } = readFreeSettings();
  loadFreeGame(disks, pegs, adjacentOnly);
}

/** Live comparison while the sliders move: how much do extra stacks help? */
function renderFreeSettings() {
  const { disks, pegs, adjacentOnly } = readFreeSettings();
  byId("free-disks-value").textContent = disks;
  byId("free-pegs-value").textContent = pegs;
  byId("free-neighbors").disabled = pegs !== 3;

  const count = (n) => `${n.toLocaleString("en-US")} ${n === 1 ? "move" : "moves"}`;
  const name = `Minimum for ${disks} ${disks === 1 ? "disk" : "disks"}`;
  const classic = count(2 ** disks - 1);
  byId("free-compare").textContent = adjacentOnly
    ? `${name}: normal rules = ${classic}, Neighbors Only (3^n − 1) = ${count(3 ** disks - 1)}`
    : `${name}: 3 pegs (2^n − 1) = ${classic}, ${Math.max(4, pegs)} pegs (Frame-Stewart) = ${count(frameStewart(disks, Math.max(4, pegs)))}`;
}

/** Plays the recursive solution from the start. The same button stops it. */
async function autoSolve() {
  timer.tick();
  if (app.autoRun) {
    app.autoRun = null;
    return renderPanels();
  }
  if (app.phase === "over" || app.busy) return;

  const { numDisks, numPegs, adjacentOnly } = currentGame().model;
  if (numPegs !== 3) return toast("Auto-solve works with 3 pegs.");
  const moves = adjacentOnly ? solveNeighbors(numDisks) : solveHanoi(numDisks).moves;
  if (moves.length > 1023) {
    return toast(`This solution has ${moves.length.toLocaleString("en-US")} moves. Choose 6 disks or fewer to watch it.`, "info", 5000);
  }

  const run = {};        // a new object for each run, so an old run can notice it was stopped
  app.autoRun = run;
  loadFreeGame(numDisks, numPegs, adjacentOnly);
  const game = currentGame();
  game.autoSolved = true;
  const speed = moves.length <= 31 ? MOVE_MS : moves.length <= 127 ? 160 : 50;   // ms per move

  for (const { from, to } of moves) {
    game.model.move(from, to);
    await animateThen(game, from, to, undefined, speed);
    if (app.autoRun !== run) return;
    await wait(speed / 4);
    if (app.autoRun !== run) return;
  }
  app.autoRun = null;
  renderPanels();
  toast(`Auto-solve finished in ${moves.length} moves.`);
}

/* ============================================================================
 * Challenge flow
 * ========================================================================== */

function startChallenge() {
  if (app.phase !== "idle" || (app.busy && !app.autoRun)) return;
  app.autoRun = null;
  app.session = new ChallengeSession();
  app.phase = "running";
  app.mode = "challenge";
  timer.start();
  loadLevel(getLevel("d3"));
}

function loadLevel(level) {
  app.games.challenge = newLevelGame(level);
  app.session.highestPlayed = Math.max(app.session.highestPlayed, LEVELS.indexOf(level));
  app.selected = null;
  board.highlight();
  render();
}

/** A click on a level button. Secret levels show their idea first. */
function chooseLevel(level) {
  timer.tick();
  if (app.phase === "over" || app.busy) return;
  if (app.phase === "idle") return toast("Press “Start Challenge” to begin.");
  if (!app.session.isUnlocked(level)) return toast(lockText(level));
  if (!level.secret) return loadLevel(level);
  openDialog({
    title: level.name,
    body: [make("p", "", level.concept)],
    buttons: [
      { text: "Play level", primary: true, action: () => loadLevel(level) },
      { text: "Cancel" }
    ]
  });
}

function lockText(level) {
  return level.needsS ? `Earn ${level.needsS} S ranks` : `Clear ${getLevel(level.needsClear).name} first`;
}

/** Saves the result of a solved puzzle and returns what the screen needs. */
function recordSolved(game) {
  const result = {
    moves: game.model.moveCount,
    hints: game.hints,
    undos: game.undos,
    seconds: (Date.now() - game.startedAt) / 1000
  };
  const outcome = game.level ? app.session.completePuzzle(game.level, result) : {};
  emit("solved", { game, result, outcome, mode: app.mode, session: app.session });
  return { ...result, ...outcome };
}

function showVictory(game, result) {
  clearToasts();
  const { model, level } = game;
  const optimal = model.minMoves();
  const body = [];
  if (result.rank) {
    body.push(make("div", `rank ${result.rank}`, result.rank), make("p", "", `${result.rank} rank`));
  }
  body.push(statsBlock([
    ["Your moves", result.moves],
    ["Minimum possible", optimal],
    ["Efficiency", `${Math.min(100, Math.round((optimal / result.moves) * 100))}%`],
    ["Time taken", formatTime(result.seconds * 1000)]
  ]));
  if (result.rank && result.rank !== "S") {
    body.push(make("p", "note", `S rank: ${optimal} moves in ${level.par} seconds, with no hints and no undo.`));
  }

  const buttons = [
    { text: "Replay", action: restartPuzzle },
    { text: "Learn how", action: () => {
      setMode("learning");
      learning.load(Math.min(5, Math.max(3, model.numDisks)));
    } }
  ];
  const next = level && LEVELS.slice(LEVELS.indexOf(level) + 1).find((l) => app.session.isUnlocked(l));
  if (next) buttons.unshift({ text: "Next Level", primary: true, action: () => chooseLevel(next) });
  openDialog({ title: `${level ? level.name : `${model.numDisks} ${model.numDisks === 1 ? "disk" : "disks"}`} solved!`, body, buttons });

  // A card for each new secret level, on top of the victory screen.
  (result.unlocked || []).filter((l) => l.secret).forEach((l) => {
    emit("unlock");
    openDialog({
      title: "UNLOCKED!",
      className: "unlock",
      body: [make("h3", "", l.name), make("p", "", l.concept)],
      buttons: [{ text: "Great!", primary: true }]
    });
  });
}

function askToFinish() {
  openDialog({
    title: "Finish the challenge now?",
    body: [make("p", "", "Your run ends and you go to the summary. The timer keeps running while you decide.")],
    buttons: [
      { text: "Finish", primary: true, action: () => {
        const secondsLeft = timer.remainingMs() / 1000;
        if (app.phase !== "running") return;
        endRun();
        emit("finished", { secondsLeft, session: app.session });
        showSummary(secondsLeft);
      } },
      { text: "Keep playing" }
    ]
  });
}

/** Shared by both endings: locks ALL input and stops anything that moves. */
function endRun() {
  app.phase = "over";
  app.selected = null;
  app.autoRun = null;
  timer.end();
  learning.lock();
  closeAllDialogs();
  hideBanner();
  render();
}

async function timeIsUp() {
  endRun();
  emit("timeUp");
  const overlay = openDialog({ title: "Time's up!", className: "time-up" });
  await wait(2500);
  if (overlay.isConnected) closeDialog(overlay);
  showSummary(0);
}

function showSummary(secondsLeft) {
  const { session } = app;
  const score = session.score(secondsLeft);
  const input = make("input");
  input.maxLength = 20;
  input.placeholder = "Your name";
  const label = make("label", "", "Name for the leaderboard ");
  label.append(input);

  openDialog({
    title: "Final Summary",
    onDismiss: backToMenu,
    body: [
      statsBlock([
        ["Puzzles completed", session.puzzlesCompleted],
        ["Total moves", session.totalMoves],
        ["Hints used", session.hintsUsed],
        ["Undos used", session.undosUsed],
        ["S ranks", session.sRanks],
        ["Time bonus", session.timeBonus(secondsLeft)],
        ["Score", score]
      ]),
      make("p", "", `Levels cleared: ${session.levelsCleared.map((l) => l.name).join(", ") || "none"}`),
      make("p", "note", "Time bonus: 1 point per second left, after clearing 3, 4 and 5 disks."),
      label
    ],
    buttons: [
      { text: "Save score", primary: true, keepOpen: true, action: (button) => {
        const place = leaderboard.add({
          name: input.value.trim() || "Player",
          score,
          sRanks: session.sRanks,
          highest: LEVELS[session.highestPlayed].name,
          date: new Date().toLocaleDateString("en-GB")
        });
        button.disabled = true;     // one run can be saved only once
        input.disabled = true;
        button.textContent = place ? `Saved: place ${place}` : "Not in the top 10";
      } },
      { text: "Back to menu", action: backToMenu }
    ]
  });
  input.focus();
}

function backToMenu() {
  app.phase = "idle";
  app.session = new ChallengeSession();
  app.games.challenge = newLevelGame(getLevel("d3"));
  learning.unlock();
  renderTimer(CHALLENGE_MS);
  setMode("challenge");
}

/* ============================================================================
 * Screens and drawing
 * ========================================================================== */

function setMode(mode) {
  if (app.phase === "over" || (app.busy && !app.autoRun)) return;
  app.autoRun = null;
  app.mode = mode;
  app.selected = null;
  board.highlight();
  if (mode !== "learning") learning.pause();
  render();
}

const isPlayMode = () => Boolean(currentGame());

function boardOptions() {
  return { selected: app.selected, ghost: Boolean(currentGame().level?.ghost) };
}

function renderBoard() {
  if (isPlayMode()) board.render(currentGame().model, boardOptions());
}

function render() {
  byId("play-screen").hidden = !isPlayMode();
  byId("learning-screen").hidden = app.mode !== "learning";
  byId("leaderboard-screen").hidden = app.mode !== "leaderboard";
  document.querySelectorAll(".mode-btn").forEach((button) => {
    button.setAttribute("aria-current", String(button.dataset.mode === app.mode));
  });
  byId("start-btn").hidden = app.phase !== "idle";
  byId("finish-btn").hidden = app.phase === "idle";
  byId("finish-btn").disabled = app.phase === "over";

  byId("mute-btn").textContent = `Sound: ${sound.muted ? "off" : "on"}`;
  byId("theme-btn").textContent = `Theme: ${Theme.current() === "light" ? "Light" : "Dark"}`;

  if (app.mode === "leaderboard") {
    renderLeaderboard(byId("leaderboard-table"), leaderboard.entries());
    renderAchievements(byId("achievement-list"), achievements);
  }
  if (app.mode === "learning") learning.render();
  renderBoard();
  renderPanels();
}

function renderPanels() {
  if (!isPlayMode()) return;
  const game = currentGame();
  const { model, level } = game;

  const rows = [
    ["Moves", model.moveCount],
    ["Minimum possible moves", model.minMoves()],
    ["Hints used", game.hints]
  ];
  if (level) rows.push(["S ranks this run", app.session.sRanks]);
  renderStats(byId("stats"), rows);
  renderInspector(byId("inspector"), model, level?.ghost);
  renderLog(byId("move-log"), model.log, "No moves yet.");
  renderLog(byId("invalid-log"), model.invalidLog, "No invalid moves.");

  const locked = app.phase === "over" || (app.mode === "challenge" && app.phase === "idle");
  const playing = Boolean(app.autoRun);
  byId("hint-btn").disabled = locked || playing || Boolean(level?.secret);
  byId("undo-btn").disabled = locked || playing || model.moveCount === 0 || model.isSolved();
  byId("restart-btn").disabled = locked;

  byId("level-banner").hidden = !level?.banner;
  byId("level-banner").textContent = level?.banner || "";
  renderLevelBar();

  const free = app.mode === "free";
  byId("free-bar").hidden = !free;
  byId("auto-btn").hidden = !free;
  byId("auto-btn").disabled = locked || model.numPegs !== 3;
  byId("auto-btn").textContent = playing ? "Stop" : "Auto-solve";
  if (free) renderFreeSettings();
}

function renderLevelBar() {
  const bar = byId("level-bar");
  bar.hidden = app.mode !== "challenge";
  if (bar.hidden) return;
  // Rebuilding would lose the keyboard focus, so only update existing buttons.
  if (!bar.children.length) {
    LEVELS.forEach((level) => {
      const button = make("button", "btn");
      button.addEventListener("click", () => chooseLevel(level));
      bar.append(button);
    });
  }
  LEVELS.forEach((level, i) => {
    const button = bar.children[i];
    const unlocked = app.session.isUnlocked(level);
    const rank = app.session.bestRanks[level.id];
    button.classList.toggle("locked", !unlocked);
    button.setAttribute("aria-pressed", String(currentGame().level === level));
    button.disabled = app.phase === "over";
    if (unlocked) {
      button.replaceChildren(level.name + (rank ? ` ★ ${rank}` : ""));
    } else {
      button.replaceChildren(`🔒 ${level.secret ? "???" : level.name}`);
      if (level.secret) button.append(make("small", "", lockText(level)));
    }
  });
}

function renderTimer(ms) {
  const element = byId("timer");
  element.textContent = formatTime(ms);
  element.classList.toggle("warn", ms <= FIVE_MINUTES && ms > ONE_MINUTE);
  element.classList.toggle("urgent", ms <= ONE_MINUTE);
}

/* ============================================================================
 * Start
 * ========================================================================== */

byId("start-btn").addEventListener("click", startChallenge);
byId("finish-btn").addEventListener("click", askToFinish);
byId("hint-btn").addEventListener("click", useHint);
byId("undo-btn").addEventListener("click", useUndo);
byId("restart-btn").addEventListener("click", restartPuzzle);
byId("auto-btn").addEventListener("click", autoSolve);
byId("free-apply").addEventListener("click", applyFreeSettings);
["free-disks", "free-pegs", "free-neighbors"].forEach((id) => {
  byId(id).addEventListener("input", renderFreeSettings);
});
byId("mute-btn").addEventListener("click", () => { sound.toggleMute(); render(); });
byId("theme-btn").addEventListener("click", () => { Theme.toggle(); render(); });
document.querySelectorAll(".mode-btn").forEach((button) => {
  button.addEventListener("click", () => setMode(button.dataset.mode));
});

byId("clear-board").addEventListener("click", () => {
  openDialog({
    title: "Clear the leaderboard?",
    body: [make("p", "", "All saved runs on this device will be deleted.")],
    buttons: [
      { text: "Clear", action: () => { leaderboard.clear(); render(); } },
      { text: "Cancel", primary: true }
    ]
  });
});

/* Presenter tools: Shift + P */
document.addEventListener("keydown", (event) => {
  if (event.shiftKey && event.code === "KeyP" && event.target.tagName !== "INPUT") {
    byId("presenter").hidden = !byId("presenter").hidden;
  }
});
document.querySelectorAll("[data-timer]").forEach((button) => {
  button.addEventListener("click", () => {
    if (!timer.isRunning()) return toast("Start the challenge first.");
    timer.setRemainingForDemo(Number(button.dataset.timer) * 1000);
  });
});
byId("unlock-all").addEventListener("click", () => {
  if (app.phase !== "running") return toast("Start the challenge first.");
  app.session.unlockAll = true;
  render();
});

/* Leaving the page would end the run, so the browser asks first. */
window.addEventListener("beforeunload", (event) => {
  if (app.phase === "running") event.preventDefault();
});

app.games.challenge = newLevelGame(getLevel("d3"));
app.games.free = newFreeGame(4, 3, false);
render();
