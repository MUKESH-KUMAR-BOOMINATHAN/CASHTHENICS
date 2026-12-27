import { expect, it } from "vitest";
import { choices, defaults, pinned, sector, slots } from "./wheel";

it("keeps the center and space below the button safe", () => {
  expect(sector(5, 4, 4)).toBe(-1);
  expect(sector(90, -20, 4)).toBe(-1);
  expect(sector(-90, 25, 4)).toBe(0);
  expect(sector(90, 25, 4)).toBe(3);
  expect(sector(0, 100, 5)).toBe(2);
});

it("keeps user ordering, skips unavailable choices and provides More", () => {
  const all = choices(undefined, [], [], defaults).Credit;
  const layout = { ...defaults, pins: { Credit: ["Other", "missing", "Bonus"] } };
  expect(slots(layout, "Credit", all).map((i) => i.key)).toEqual(["Other", "Bonus", "more"]);
  expect(pinned(defaults, "Credit", all)).toHaveLength(4);
});

it("offers a way to start before the first record exists", () => {
  expect(slots(defaults, "Savings", [])[0].key).toBe("new");
  expect(slots(defaults, "Habits", [])[0].key).toBe("new");
});
