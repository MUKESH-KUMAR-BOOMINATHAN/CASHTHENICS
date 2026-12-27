import { afterEach, expect, it, vi } from "vitest";
import { createHold } from "./hold";

afterEach(() => { vi.useRealTimers(); });

it("keeps a short tap available for adding an expense", () => {
  vi.useFakeTimers();
  const show = vi.fn();
  const hold = createHold(show);
  hold.start(0, 0);
  vi.advanceTimersByTime(499);
  hold.stop();
  vi.runAllTimers();
  expect(show).not.toHaveBeenCalled();
  expect(hold.allowClick(1)).toBe(true);
});

it("opens once on hold and suppresses release without blocking keyboard or the next tap", () => {
  vi.useFakeTimers();
  const show = vi.fn();
  const hold = createHold(show);
  hold.start(0, 0);
  hold.move(3, 5);
  vi.advanceTimersByTime(1000);
  hold.stop();
  expect(show).toHaveBeenCalledTimes(1);
  expect(hold.allowClick(1)).toBe(false);
  expect(hold.allowClick(0)).toBe(true);
  hold.start(0, 0);
  hold.stop();
  expect(hold.allowClick(1)).toBe(true);
});

it.each(["drag", "cancel"])("ignores a %s", reason => {
  vi.useFakeTimers();
  const show = vi.fn();
  const hold = createHold(show);
  hold.start(10, 10);
  if (reason === "drag") hold.move(10, 25);
  else hold.cancel();
  vi.runAllTimers();
  expect(show).not.toHaveBeenCalled();
  expect(hold.allowClick(1)).toBe(false);
});
