/* ============================================================================
 * Leaderboard.js - the top 10 runs, saved in this browser (MODEL layer)
 * ----------------------------------------------------------------------------
 * localStorage can fail (private window, blocked, full), so every read and
 * write is inside try/catch. If it fails, the list lives in memory instead.
 * ========================================================================== */

/** Small safe wrapper around localStorage, shared by the other files too. */
const SafeStorage = {
  memory: {},
  read(key, fallback) {
    if (key in this.memory) return this.memory[key];
    try {
      const text = localStorage.getItem(key);
      if (text !== null) return JSON.parse(text);
    } catch (error) { /* storage blocked or damaged: use the fallback */ }
    return fallback;
  },
  write(key, value) {
    this.memory[key] = value;
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) { /* keep only the memory copy for this session */ }
  }
};

class Leaderboard {
  constructor(storage = SafeStorage) {
    this.storage = storage;
    this.key = "hanoi-leaderboard";
  }

  entries() {
    const list = this.storage.read(this.key, []);
    return Array.isArray(list) ? list : [];
  }

  /** Adds a run, keeps the best 10. Returns its place (1 = best) or 0. */
  add(entry) {
    const list = [...this.entries(), entry]
      .sort((a, b) => b.score - a.score)   // highest score first
      .slice(0, 10);
    this.storage.write(this.key, list);
    return list.indexOf(entry) + 1;
  }

  clear() {
    this.storage.write(this.key, []);
  }
}

if (typeof module !== "undefined") module.exports = { Leaderboard, SafeStorage };
