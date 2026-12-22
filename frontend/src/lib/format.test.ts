import { describe, expect, it } from "vitest";
import { addDays, cleanAmountInput, friendlyDate, rupees, rupeesShort, savedAtLabel } from "./format";

describe("rupees", () => {
  it("uses Indian digit grouping", () => {
    expect(rupees("125000")).toBe("₹1,25,000");
    expect(rupees(1234567)).toBe("₹12,34,567");
  });
  it("shows paise only when present", () => {
    expect(rupees("180.50")).toBe("₹180.50");
    expect(rupees("180.00")).toBe("₹180");
  });
  it("handles negatives and junk", () => {
    expect(rupees(-500)).toBe("−₹500");
    expect(rupees("abc")).toBe("₹0");
  });
  it("short form", () => {
    expect(rupeesShort(980)).toBe("₹980");
    expect(rupeesShort(45200)).toBe("₹45k");
    expect(rupeesShort(125000)).toBe("₹1.3L");
  });
});

describe("cleanAmountInput", () => {
  it("keeps one dot and two decimals", () => {
    expect(cleanAmountInput("12.345")).toBe("12.34");
    expect(cleanAmountInput("1.2.3")).toBe("1.23");
    expect(cleanAmountInput("₹1,200")).toBe("1200");
    expect(cleanAmountInput("007")).toBe("7");
  });
});

describe("dates", () => {
  it("crosses month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("friendly labels", () => {
    expect(friendlyDate("2026-11-24", "2026-11-24")).toBe("Today");
    expect(friendlyDate("2026-11-23", "2026-11-24")).toBe("Yesterday");
  });
});

describe("savedAtLabel", () => {
  const now = new Date(2026, 11, 24, 18, 0);
  it("is empty when nothing was ever saved", () => {
    expect(savedAtLabel(null, now)).toBe("");
  });
  it("shows only the time for a copy from today", () => {
    const label = savedAtLabel(new Date(2026, 11, 24, 10, 42).getTime(), now);
    expect(label.startsWith(" · showing what was saved at ")).toBe(true);
    expect(label).toMatch(/10:42/);
  });
  it("adds the date for an older copy", () => {
    const label = savedAtLabel(new Date(2026, 11, 22, 9, 5).getTime(), now);
    expect(label).toMatch(/^ · showing what was saved on 22 Dec, /);
    expect(label).toMatch(/9:05/);
  });
});
