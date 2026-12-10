/**
 * Keeps the page's keys while focus is nowhere. ViewHost takes ↑ ↓ ← → Home End, `/` and F pressed
 * with focus on the body (its `stray` and `slash` handlers, on the window), so a view works without a
 * click first. That suits an app that is the whole window; on a landing page those keys scroll the
 * page and belong to it. The view still gets every key once it has focus (a click or Tab into it).
 *
 * ViewHost has no option for this yet, so this stops those keys on their way to its window
 * listener: a capturing listener on the window runs first, and stopping the event there leaves the
 * browser's own action (scrolling) alone. Returns the function that takes it off.
 */
const KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
  "/",
  "f",
  "F",
]);

export function holdStrayKeys(): () => void {
  const hold = (e: KeyboardEvent) => {
    if (!KEYS.has(e.key) || e.altKey) return;
    if (e.target === document.body || e.target === document.documentElement)
      e.stopPropagation();
  };
  addEventListener("keydown", hold, true);
  return () => removeEventListener("keydown", hold, true);
}
