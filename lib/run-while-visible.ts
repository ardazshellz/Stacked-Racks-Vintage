// Calls step(ms since the last frame) once per animation frame, only while el is on screen.
// start() runs before each (re)start, so the caller can pick up where el is now.
export function runWhileVisible(el: Element, start: () => void, step: (ms: number) => void) {
  let frame = 0, last = 0;
  const tick = (now: number) => {
    step(Math.min(now - last, 100)); // a stalled or background tab must not leap ahead
    last = now;
    frame = requestAnimationFrame(tick);
  };
  const run = () => {
    cancelAnimationFrame(frame);
    start();
    frame = requestAnimationFrame((now) => { last = now; tick(now); });
  };
  const io = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver((entries) => {
    if (entries[entries.length - 1].isIntersecting) run();
    else cancelAnimationFrame(frame);
  });
  if (io) io.observe(el);
  else run();
  return () => { io?.disconnect(); cancelAnimationFrame(frame); };
}
