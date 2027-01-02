import assert from "node:assert/strict";
import test from "node:test";
import { runWhileVisible } from "../lib/run-while-visible.ts";

test("frames run only while on screen, never leap, and stop on cleanup", () => {
  const frames = new Map<number, (now: number) => void>();
  let id = 0, seen: (e: { isIntersecting: boolean }[]) => void = () => {}, disconnected = false;
  const frame = (now: number) => { const [[key, f]] = frames; frames.delete(key); f(now); };
  Object.assign(globalThis, {
    requestAnimationFrame: (f: (now: number) => void) => { frames.set(++id, f); return id; },
    cancelAnimationFrame: (key: number) => { frames.delete(key); },
    IntersectionObserver: class {
      constructor(cb: typeof seen) { seen = cb; }
      observe() {}
      disconnect() { disconnected = true; }
    },
  });

  let starts = 0;
  const steps: number[] = [];
  const stop = runWhileVisible({} as Element, () => { starts++; }, (ms) => steps.push(ms));
  assert.equal(frames.size, 0);
  seen([{ isIntersecting: true }]);
  seen([{ isIntersecting: true }]);
  assert.equal(frames.size, 1);
  frame(1000); frame(1016); frame(61016);
  assert.deepEqual(steps, [0, 16, 100]);
  seen([{ isIntersecting: false }]);
  assert.equal(frames.size, 0);
  seen([{ isIntersecting: true }]);
  frame(90000);
  assert.deepEqual([starts, steps.at(-1)], [3, 0]);
  stop();
  assert.deepEqual([frames.size, disconnected], [0, true]);

  delete (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver;
  runWhileVisible({} as Element, () => {}, () => {})();
  runWhileVisible({} as Element, () => {}, () => {});
  assert.equal(frames.size, 1);
});
