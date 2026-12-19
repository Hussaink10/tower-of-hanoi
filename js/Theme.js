/* ============================================================================
 * Theme.js - Dark / Light theme (VIEW layer)
 * ----------------------------------------------------------------------------
 * Loaded in <head>, BEFORE the page is drawn, so the saved theme is there from
 * the first moment and the wrong colors never flash. The colors themselves are
 * in css/style.css; this file only sets <html data-theme="dark | light">.
 * ========================================================================== */

const Theme = {
  key: "hanoi-theme",

  current() {
    return document.documentElement.dataset.theme;
  },

  /** Uses the saved choice. Dark is the default, also if storage is blocked. */
  load() {
    let saved = null;
    try {
      saved = localStorage.getItem(this.key);
    } catch (error) { /* storage blocked: use the default */ }
    document.documentElement.dataset.theme = saved === "light" ? "light" : "dark";
  },

  toggle() {
    const next = this.current() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(this.key, next);
    } catch (error) { /* the theme still works, it is just not remembered */ }
  }
};

Theme.load();
