/* ============================================================================
 * Sound.js - short, quiet sounds made with the Web Audio API (no audio files)
 * ----------------------------------------------------------------------------
 * Browsers allow sound only after the player has clicked, so the AudioContext
 * is created on the first click. If audio fails, the game simply stays silent.
 * ========================================================================== */

/* Each note: [frequency in Hz, start in seconds, length in seconds]. */
const SOUNDS = {
  select:      { wave: "sine",     notes: [[520, 0, 0.07]] },
  drop:        { wave: "triangle", notes: [[300, 0, 0.06], [200, 0.05, 0.1]] },
  invalid:     { wave: "square",   notes: [[110, 0, 0.18]] },
  hint:        { wave: "sine",     notes: [[660, 0, 0.1], [880, 0.1, 0.14]] },
  cleared:     { wave: "triangle", notes: [[523, 0, 0.1], [659, 0.1, 0.1], [784, 0.2, 0.18]] },
  sRank:       { wave: "triangle", notes: [[523, 0, 0.08], [659, 0.08, 0.08], [784, 0.16, 0.08], [1047, 0.24, 0.15]] },
  achievement: { wave: "sine",     notes: [[784, 0, 0.1], [1175, 0.1, 0.2]] },
  fiveMinutes: { wave: "sine",     notes: [[440, 0, 0.14], [440, 0.2, 0.16]] },
  oneMinute:   { wave: "square",   notes: [[740, 0, 0.08], [740, 0.12, 0.08], [740, 0.24, 0.12]] },
  timeUp:      { wave: "sawtooth", notes: [[330, 0, 0.12], [247, 0.12, 0.12], [165, 0.24, 0.15]] }
};
const VOLUME = 0.06;

class SoundPlayer {
  constructor(storage) {
    this.storage = storage;
    this.muted = storage.read("hanoi-muted", false) === true;
    this.context = null;
    document.addEventListener("click", () => this.start(), { once: true, capture: true });
  }

  start() {
    try {
      this.context = new AudioContext();
    } catch (error) {
      this.context = null;   // no audio on this device: stay silent
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    this.storage.write("hanoi-muted", this.muted);
  }

  play(name) {
    const sound = SOUNDS[name];
    if (!sound || this.muted || !this.context) return;
    try {
      sound.notes.forEach(([frequency, start, length]) => {
        const from = this.context.currentTime + start;
        const oscillator = this.context.createOscillator();
        const volume = this.context.createGain();
        oscillator.type = sound.wave;
        oscillator.frequency.value = frequency;
        volume.gain.setValueAtTime(VOLUME, from);
        volume.gain.exponentialRampToValueAtTime(0.0001, from + length);   // fade out
        oscillator.connect(volume).connect(this.context.destination);
        oscillator.start(from);
        oscillator.stop(from + length);
      });
    } catch (error) { /* never let a sound problem stop the game */ }
  }

  /** Game events have the same names as the sounds, with two exceptions. */
  handle(event, data) {
    if (event === "solved") this.play(data.outcome.rank === "S" ? "sRank" : "cleared");
    else this.play(event === "unlock" ? "achievement" : event);
  }
}
