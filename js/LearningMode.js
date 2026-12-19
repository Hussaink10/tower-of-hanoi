/* ============================================================================
 * LearningMode.js - step-by-step solution and the recursion tree
 * ----------------------------------------------------------------------------
 * Learning Mode has its OWN GameModel and its OWN board, so it can never
 * change the player's challenge. It also has no access to the timer.
 * ========================================================================== */

class LearningMode {
  /** onFullAutoplay(numDisks) is called when autoplay ran from start to end. */
  constructor({ onFullAutoplay = () => {} } = {}) {
    this.onFullAutoplay = onFullAutoplay;
    this.board = new BoardView(byId("learn-board"));
    this.locked = false;       // true after "Time's up!"
    this.busy = false;         // true while a disk is moving
    this.playing = false;
    this.playTimeout = null;

    byId("learn-prev").addEventListener("click", () => this.manualStep(() => this.previous()));
    byId("learn-next").addEventListener("click", () => this.manualStep(() => this.next()));
    byId("learn-play").addEventListener("click", () => this.autoplay());
    byId("learn-pause").addEventListener("click", () => this.pause());

    this.sizeButtons = [3, 4, 5].map((n) => {
      const button = make("button", "btn", `${n} disks`);
      button.addEventListener("click", () => this.load(n));
      byId("learn-sizes").append(button);
      return button;
    });
    this.load(3);
  }

  /** Runs the recursive solver once and prepares the steps and the tree. */
  load(numDisks) {
    if (this.locked || this.busy) return;
    this.pause();
    this.numDisks = numDisks;
    this.model = new GameModel(numDisks, 3, { undoWhenSolved: true });
    const { moves, callTree } = solveHanoi(numDisks, 0, 2, 1);
    this.moves = moves;
    this.step = 0;                 // how many moves have been made
    this.watchedFromStart = false;

    this.callOfMove = [];          // move index -> the call that made it
    this.parentOf = new Map();     // call -> the call that called it
    this.indexCalls(callTree, null);

    byId("learn-steps").replaceChildren(...moves.map((m, i) => make("li", "",
      `${i + 1}. Move Disk ${m.disk} from Peg ${PEG_NAMES[m.from]} to Peg ${PEG_NAMES[m.to]}`)));
    this.drawTree(callTree);
    this.render();
  }

  /** Visits every call in the tree (the visit itself is recursive too). */
  indexCalls(call, parent) {
    this.callOfMove[call.moveIndex] = call;
    this.parentOf.set(call, parent);
    call.children.forEach((child) => this.indexCalls(child, call));
  }

  /* ---------- Controls ---------- */

  /** Previous/Next by hand: stops autoplay, so it is no longer a full watch. */
  manualStep(action) {
    this.pause();
    this.watchedFromStart = false;
    action();
  }

  async next(ms = MOVE_MS) {
    if (this.locked || this.busy || this.step >= this.moves.length) return;
    const { from, to } = this.moves[this.step];
    this.model.move(from, to);
    this.step++;
    await this.animate(from, to, ms);
  }

  /** "Previous" is undo: it pops the last move from the history stack. */
  async previous() {
    if (this.locked || this.busy) return;
    const undone = this.model.undo();
    if (!undone) return;
    this.step--;
    await this.animate(undone.from, undone.to, MOVE_MS);
  }

  async animate(from, to, ms) {
    this.busy = true;
    const moving = this.board.showMove(this.model, from, to, ms);
    this.render(false);
    await moving;
    this.busy = false;
    this.renderButtons();
  }

  async autoplay() {
    if (this.locked || this.playing || this.busy) return;
    if (this.step >= this.moves.length) this.load(this.numDisks);   // start again
    if (this.step === 0) this.watchedFromStart = true;
    this.playing = true;
    this.renderButtons();

    const playNext = async () => {
      await this.next();
      if (!this.playing) return;                       // paused during the move
      if (this.step >= this.moves.length) {
        const watchedAll = this.watchedFromStart;
        this.playing = false;
        this.renderButtons();
        if (watchedAll) this.onFullAutoplay(this.numDisks);
        return;
      }
      const speed = Number(byId("learn-speed").value); // 1 = slow ... 5 = fast
      this.playTimeout = setTimeout(playNext, 2600 - speed * 480);
    };
    playNext();
  }

  pause() {
    this.playing = false;
    clearTimeout(this.playTimeout);
    if (this.model) this.renderButtons();
  }

  /** Called by main.js when the challenge time is over. */
  lock() {
    this.pause();
    this.locked = true;
    this.renderButtons();
  }

  unlock() {
    this.locked = false;
    this.renderButtons();
  }

  /* ---------- Drawing ---------- */

  render(drawBoard = true) {
    if (drawBoard) this.board.render(this.model);
    this.renderButtons();
    this.renderSteps();
    this.renderTreeState();
    this.renderNotes();
  }

  renderButtons() {
    const atEnd = this.step >= this.moves.length;
    byId("learn-prev").disabled = this.locked || this.step === 0;
    byId("learn-next").disabled = this.locked || atEnd;
    byId("learn-play").disabled = this.locked || this.playing;
    byId("learn-play").textContent = atEnd && !this.playing ? "Play again" : "Autoplay";
    byId("learn-pause").disabled = this.locked || !this.playing;
    byId("learn-speed").disabled = this.locked;
    this.sizeButtons.forEach((button, i) => {
      button.disabled = this.locked;
      button.setAttribute("aria-pressed", String(this.numDisks === i + 3));
    });
  }

  renderSteps() {
    const list = byId("learn-steps");
    [...list.children].forEach((item, i) => {
      item.className = i === this.step - 1 ? "current" : i < this.step - 1 ? "done" : "";
    });
    // Scroll only inside the list, never the whole page.
    const current = list.children[Math.max(0, this.step - 1)];
    list.scrollTop = current.offsetTop - list.offsetTop - list.clientHeight / 2;
  }

  /** The active call stack of a call: the call itself and all its ancestors. */
  callStack(call) {
    const stack = [];
    for (let c = call; c; c = this.parentOf.get(c)) stack.unshift(c);
    return stack;   // first = hanoi(n) at the root, last = the current call
  }

  callText(call) {
    return `hanoi(${call.n}, ${PEG_NAMES[call.from]}→${PEG_NAMES[call.to]} via ${PEG_NAMES[call.spare]})`;
  }

  /** Draws the call tree as SVG. Leaves are the base cases hanoi(1, ...). */
  drawTree(root) {
    const BOX_W = 196, BOX_H = 36, GAP_X = 14, GAP_Y = 30;
    const svgNS = "http://www.w3.org/2000/svg";
    const svgMake = (tag, attributes) => {
      const element = document.createElementNS(svgNS, tag);
      Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
      return element;
    };
    const leaves = 2 ** (root.n - 1);
    const width = leaves * (BOX_W + GAP_X) + 8;
    const height = root.n * (BOX_H + GAP_Y) - GAP_Y + 8;
    const svg = svgMake("svg", { width, height, viewBox: `0 0 ${width} ${height}` });
    const lines = svgMake("g", {});
    svg.append(lines);

    this.treeBoxes = new Map();    // call -> { group, x }
    let nextLeaf = 0;

    const place = (call) => {
      const childX = call.children.map(place);
      // A leaf takes the next free column; a parent sits between its children.
      const x = childX.length
        ? (childX[0] + childX[1]) / 2
        : 4 + GAP_X / 2 + BOX_W / 2 + nextLeaf++ * (BOX_W + GAP_X);
      const y = 4 + call.depth * (BOX_H + GAP_Y);
      childX.forEach((cx) => lines.append(svgMake("line",
        { x1: x, y1: y + BOX_H, x2: cx, y2: y + BOX_H + GAP_Y })));

      const group = svgMake("g", {});
      group.append(svgMake("rect", { x: x - BOX_W / 2, y, width: BOX_W, height: BOX_H, rx: 8 }));
      const text = svgMake("text", { x, y: y + BOX_H / 2 });
      text.textContent = this.callText(call);
      group.append(text);
      svg.append(group);
      this.treeBoxes.set(call, { group, x });
      return x;
    };
    place(root);
    byId("learn-tree").replaceChildren(svg);
  }

  renderTreeState() {
    const current = this.callOfMove[this.step - 1];
    const stack = current ? this.callStack(current) : [];
    this.treeBoxes.forEach(({ group }, call) => {
      const state = call === current ? "current"
        : (call.moveIndex < this.step ? "done " : "") + (stack.includes(call) ? "active" : "");
      group.setAttribute("class", state);
    });
    if (current) {
      const box = byId("learn-tree");
      box.scrollLeft = this.treeBoxes.get(current).x - box.clientWidth / 2;
    }
  }

  renderNotes() {
    const notes = byId("learn-notes");
    const call = this.callOfMove[this.step - 1];
    if (!call) {
      notes.replaceChildren(
        make("p", "", `Goal: move ${this.numDisks} disks from A to C using B as spare.`),
        make("p", "", "Press Next or Autoplay to start."));
      return;
    }

    // Base-case calls are explained through the sub-problem they belong to.
    const problem = call.n === 1 && this.parentOf.get(call) ? this.parentOf.get(call) : call;
    const [from, to, spare] = [problem.from, problem.to, problem.spare].map((i) => PEG_NAMES[i]);

    let role;
    if (call.n > 1) {
      role = `Middle step: the smaller disks are out of the way, so Disk ${call.n} moves straight to ${PEG_NAMES[call.to]}.`;
    } else if (problem.children[0] === call) {
      role = "Base case (n = 1): first move the smaller disk out of the way.";
    } else {
      role = "Base case (n = 1): put the smaller disk back on top.";
    }

    const calls = make("ol", "calls");
    this.callStack(call).forEach((c) => calls.append(make("li", "", this.callText(c))));
    notes.replaceChildren(
      make("p", "", `Moving the top ${problem.n} disks from ${from} to ${to} using ${spare} as spare (sub-problem of size ${problem.n}).`),
      make("p", "", role),
      make("p", "note", "Stack operations of this step:"),
      make("p", "ops", this.model.lastOps.slice(-2).join(", ")),
      make("p", "note", "Active calls (the system call stack):"),
      calls);
  }
}
