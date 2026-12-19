/* ============================================================================
 * Timer.js - the global 20-minute challenge timer (MODEL layer)
 * ----------------------------------------------------------------------------
 * KEY IDEA: we do NOT count down a number. We store the moment the challenge
 * ends (endTime) and compute   remaining = endTime - now   on every tick.
 *   - A slow or sleeping browser tab cannot make the timer drift.
 *   - It cannot be paused: there is no pause() method, and no other feature
 *     (hints, learning mode, restart...) touches endTime.
 * ========================================================================== */

const CHALLENGE_MS = 20 * 60 * 1000;
const FIVE_MINUTES = 5 * 60 * 1000;
const ONE_MINUTE = 60 * 1000;

class ChallengeTimer {
  /** callbacks: { onTick(ms), onFiveMinutes(), onOneMinute(), onExpire() } */
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.endTime = null;       // null = no challenge is running
    this.intervalId = null;
  }

  start() {
    this.endTime = Date.now() + CHALLENGE_MS;
    this.firedFive = false;    // each warning may fire only once
    this.firedOne = false;
    clearInterval(this.intervalId);
    this.intervalId = setInterval(() => this.tick(), 250);
    this.tick();
  }

  isRunning() {
    return this.endTime !== null;
  }

  remainingMs() {
    if (!this.isRunning()) return 0;
    return Math.max(0, this.endTime - Date.now());
  }

  /** Runs 4 times per second, and also before every player action. */
  tick() {
    if (!this.isRunning()) return;
    const remaining = this.remainingMs();
    this.notify("onTick", remaining);

    if (remaining === 0) {
      this.end();
      this.notify("onExpire");
    } else if (remaining <= ONE_MINUTE && !this.firedOne) {
      this.firedOne = true;
      this.firedFive = true;   // too late for the 5-minute message
      this.notify("onOneMinute");
    } else if (remaining <= FIVE_MINUTES && !this.firedFive) {
      this.firedFive = true;
      this.notify("onFiveMinutes");
    }
  }

  /** Ends the run for good (time is up, or "Finish Challenge"). No resume. */
  end() {
    clearInterval(this.intervalId);
    this.endTime = null;
  }

  /** PRESENTER TOOL ONLY: moves endTime. The timer itself keeps running. */
  setRemainingForDemo(ms) {
    if (!this.isRunning()) return;
    this.endTime = Date.now() + ms;
    this.firedFive = ms < FIVE_MINUTES;
    this.firedOne = ms < ONE_MINUTE;
    this.tick();
  }

  notify(name, value) {
    if (this.callbacks[name]) this.callbacks[name](value);
  }
}

/** 65000 -> "01:05". Rounds up, so 00:00 appears only when time is over. */
function formatTime(ms) {
  const total = Math.ceil(ms / 1000);
  const minutes = String(Math.floor(total / 60)).padStart(2, "0");
  const seconds = String(total % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

if (typeof module !== "undefined") module.exports = { ChallengeTimer, formatTime, CHALLENGE_MS };
