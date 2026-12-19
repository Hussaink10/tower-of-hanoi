/* ============================================================================
 * UI.js - everything that draws on the screen (VIEW layer)
 * ----------------------------------------------------------------------------
 * The view never changes a stack. It reads disks with toArray() and peek(),
 * draws them, and tells main.js which peg was clicked.
 * ========================================================================== */

const byId = (id) => document.getElementById(id);

/** Creates an element. textContent is used, so names can never inject HTML. */
function make(tag, className = "", text = "") {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== "") element.textContent = text;
  return element;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const MOVE_MS = 350;
const prefersLessMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------------------------------------------------------------------------
 * BoardView - draws one GameModel. Used by the game and by Learning Mode.
 * ------------------------------------------------------------------------- */
class BoardView {
  /** onPegClick(index) is optional; without it the board is only a picture. */
  constructor(container, onPegClick = null) {
    this.container = container;
    this.onPegClick = onPegClick;
    this.pegs = [];
  }

  /** Creates the peg buttons. Only needed when the number of pegs changes. */
  buildPegs(count) {
    this.container.replaceChildren();
    this.pegs = [];
    for (let i = 0; i < count; i++) {
      const button = make("button", "peg");
      button.type = "button";
      button.disabled = !this.onPegClick;
      button.addEventListener("click", () => this.onPegClick(i));
      button.stack = make("span", "stack");
      button.label = make("span", "peg-label");
      button.append(button.stack, button.label);
      this.container.append(button);
      this.pegs.push(button);
    }
  }

  /** options: { selected: peg index or null, ghost: hide disks below the top } */
  render(model, options = {}) {
    if (this.pegs.length !== model.numPegs) this.buildPegs(model.numPegs);
    this.container.style.setProperty("--levels", Math.max(3, model.numDisks));

    model.pegs.forEach((peg, index) => {
      const button = this.pegs[index];
      const disks = peg.toArray();   // bottom to top, for drawing only
      button.stack.replaceChildren(...disks.map((disk, position) => {
        const isTop = position === disks.length - 1;
        const hidden = options.ghost && !isTop;
        return this.drawDisk(disk, model.numDisks, hidden, isTop && options.selected === index);
      }));

      const [name, role] = model.pegLabel(index).split(" (");
      button.label.replaceChildren(name, make("span", "", `(${role}`));
      button.setAttribute("aria-label", `${model.pegLabel(index)}, ${peg.size()} disks, ` +
        (peg.isEmpty() ? "empty" : `top disk ${peg.peek()}`));
    });
  }

  drawDisk(disk, numDisks, hidden, selected) {
    const element = make("span", "disk", hidden ? "?" : String(disk));
    // Hidden disks all get the same size, so the width gives nothing away.
    const share = numDisks > 1 ? (disk - 1) / (numDisks - 1) : 1;
    element.style.width = hidden ? "80%" : `${36 + 60 * share}%`;
    if (hidden) element.classList.add("hidden-disk");
    else element.style.setProperty("--color", `var(--disk-${disk})`);
    if (selected) element.classList.add("selected");
    return element;
  }

  /**
   * Call this AFTER the model has moved a disk. We measure where the disk was,
   * draw the new state, then animate from the old place to the new one:
   * lift up, travel in an arc, drop down.
   */
  async showMove(model, from, to, ms = MOVE_MS, options = {}) {
    const oldDisk = this.pegs[from].stack.lastElementChild;
    const start = oldDisk ? oldDisk.getBoundingClientRect() : null;
    this.render(model, options);
    const disk = this.pegs[to].stack.lastElementChild;
    if (!start || !disk || prefersLessMotion()) return;

    const end = disk.getBoundingClientRect();
    const dx = start.left + start.width / 2 - (end.left + end.width / 2);
    const dy = start.top - end.top;
    // Height needed to pass above the rods, measured from the final place.
    const above = this.pegs[to].stack.getBoundingClientRect().top - end.height - end.top;

    disk.classList.add("moving");
    disk.animate([
      { transform: `translate(${dx}px, ${dy}px)` },
      { transform: `translate(${dx}px, ${above}px)`, offset: 0.3 },
      { transform: `translate(${dx / 2}px, ${above - end.height * 0.5}px)`, offset: 0.5 },
      { transform: `translate(0, ${above}px)`, offset: 0.7 },
      { transform: "translate(0, 0)" }
    ], { duration: ms, easing: "ease-in-out" });
    await wait(ms);
    disk.classList.remove("moving");
  }

  shake(index) {
    const button = this.pegs[index];
    button.classList.remove("shake");
    void button.offsetWidth;          // restart the CSS animation
    button.classList.add("shake");
  }

  highlight(...indexes) {
    this.pegs.forEach((button, i) => button.classList.toggle("hint", indexes.includes(i)));
  }
}

/* ---------------------------------------------------------------------------
 * Side panels
 * ------------------------------------------------------------------------- */

/** rows: [["Moves", 3], ...] drawn as a two-column list. */
function renderStats(container, rows) {
  container.replaceChildren(...rows.flatMap(([label, value]) =>
    [make("dt", "", label), make("dd", "", String(value))]));
}

/** Draws a log and keeps its newest line visible. Only new lines are added. */
function renderLog(list, lines, emptyText) {
  if (list.source !== lines || lines.length === 0) {   // a different game
    list.replaceChildren();
    list.source = lines;
  }
  if (lines.length === 0) {
    list.append(make("li", "empty", emptyText));
    return;
  }
  list.querySelector(".empty")?.remove();
  while (list.children.length > lines.length) list.lastElementChild.remove();   // undo
  for (let i = list.children.length; i < lines.length; i++) {
    list.append(make("li", "", lines[i]));
  }
  list.scrollTop = list.scrollHeight;
}

/** Stack Inspector: "A: top → [1, 2, 3]" and the latest push/pop. */
function renderInspector(container, model, ghost = false) {
  const rows = model.pegs.map((peg, index) => {
    const topFirst = peg.toArray().reverse()
      .map((disk, i) => (ghost && i > 0 ? "?" : disk));
    return make("div", "", `${PEG_NAMES[index]}: top → [${topFirst.join(", ")}]`);
  });
  const ops = make("div", "ops");
  const lines = model.lastOps.length ? model.lastOps : ["No stack operation yet"];
  lines.forEach((line) => ops.append(make("div", "", line)));
  container.replaceChildren(...rows, ops);
}

/* ---------------------------------------------------------------------------
 * Messages: toasts and the big warning banner
 * ------------------------------------------------------------------------- */

/** Lifts the message layer above any open dialog. */
function raiseMessages() {
  const layer = byId("messages");
  if (!layer.showPopover) return;    // old browser: it is a normal element
  if (layer.matches(":popover-open")) layer.hidePopover();
  layer.showPopover();
}

function toast(text, kind = "info", ms = 3500) {
  raiseMessages();
  const box = byId("toasts");
  if (kind !== "achievement") clearToasts();   // only the newest message
  const item = make("div", `toast ${kind}`, text);
  box.append(item);
  setTimeout(() => item.remove(), ms);
}

/** Achievements stay until their own time is over. */
function clearToasts() {
  document.querySelectorAll(".toast:not(.achievement)").forEach((item) => item.remove());
}

let bannerTimeout = null;
function showBanner(text, kind, ms = 7000) {
  const banner = byId("banner");
  banner.textContent = text;
  banner.className = `banner ${kind}`;
  banner.hidden = false;
  raiseMessages();
  clearTimeout(bannerTimeout);
  bannerTimeout = setTimeout(hideBanner, ms);
}

function hideBanner() {
  byId("banner").hidden = true;
}

/* ---------------------------------------------------------------------------
 * Dialogs - the browser's own <dialog> keeps the keyboard focus inside
 * ------------------------------------------------------------------------- */

/**
 * buttons: [{ text, primary, action, keepOpen }]
 * onDismiss runs if the player presses Escape.
 */
function openDialog({ title, body = [], buttons = [], className = "", onDismiss = null }) {
  const dialog = make("dialog", className);
  dialog.append(make("h2", "", title), ...body);
  dialog.setAttribute("aria-label", title);

  const row = make("div", "controls");
  buttons.forEach(({ text, primary, action, keepOpen }) => {
    const button = make("button", primary ? "btn primary" : "btn", text);
    button.type = "button";
    button.addEventListener("click", () => {
      if (!keepOpen) closeDialog(dialog);
      if (action) action(button);
    });
    row.append(button);
  });
  if (buttons.length) dialog.append(row);

  dialog.addEventListener("close", () => {
    // closeDialog() removes the dialog first, so this is only for Escape.
    if (!dialog.isConnected) return;
    dialog.remove();
    if (onDismiss) onDismiss();
  });
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

function closeDialog(dialog) {
  dialog.close();
  dialog.remove();
}

function closeAllDialogs() {
  document.querySelectorAll("dialog").forEach(closeDialog);
}

function statsBlock(rows) {
  const list = make("dl", "stats");
  renderStats(list, rows);
  return list;
}

/* ---------------------------------------------------------------------------
 * Leaderboard table
 * ------------------------------------------------------------------------- */
function renderLeaderboard(container, entries) {
  if (entries.length === 0) {
    container.replaceChildren(make("p", "", "No runs yet. Finish a challenge to be the first!"));
    return;
  }
  const table = make("table");
  const addRow = (tag, cells) => {
    const row = make("tr");
    cells.forEach((cell) => row.append(make(tag, "", String(cell))));
    table.append(row);
  };
  addRow("th", ["Rank", "Name", "Score", "S ranks", "Highest level", "Date"]);
  entries.forEach((e, i) => addRow("td", [i + 1, e.name, e.score, e.sRanks, e.highest, e.date]));
  container.replaceChildren(table);
}

function renderAchievements(list, achievements) {
  list.replaceChildren(...ACHIEVEMENTS.map(({ id, name, text }) => {
    const earned = achievements.has(id);
    const item = make("li", earned ? "earned" : "");
    item.append(make("b", "", `${earned ? "★" : "☆"} ${name}${earned ? " (earned)" : ""}`), text);
    return item;
  }));
}
