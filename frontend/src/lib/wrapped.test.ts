import { expect, it } from "vitest";
import { showMonthEndWrapped } from "./format";

it.each(["2026-01-26", "2026-02-28", "2028-02-29", "2026-04-30", "2026-12-31"])(
  "shows the Home recap on %s",
  date => expect(showMonthEndWrapped(date)).toBe(true),
);

it.each(["2026-01-25", "2026-03-01", "2027-01-01"])(
  "keeps the recap in the Wrapped tab only on %s",
  date => expect(showMonthEndWrapped(date)).toBe(false),
);
