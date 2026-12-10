import { describe, expect, it } from "vitest";
import { termProgress } from "../../src/domain/term-progress";

describe("termProgress", () => {
  // 03/08 to 19/12/2026: 139 days, 20 weeks.
  const start = "2026-08-03";
  const end = "2026-12-19";

  it("counts the first day as week 1", () => {
    expect(termProgress(start, end, start)).toMatchObject({ status: "during", week: 1, totalWeeks: 20 });
  });

  it("finds the week, the percent and the days left in the middle", () => {
    expect(termProgress(start, end, "2026-12-10")).toEqual({
      status: "during",
      week: 19,
      totalWeeks: 20,
      percent: 94,
      daysLeft: 9,
    });
  });

  it("is 100% with no days left on the last day", () => {
    expect(termProgress(start, end, end)).toMatchObject({ percent: 100, daysLeft: 0, week: 20 });
  });

  it("says how many days until the start before it begins", () => {
    expect(termProgress(start, end, "2026-07-31")).toEqual({ status: "before", daysUntilStart: 3, totalWeeks: 20 });
  });

  it("marks a finished term", () => {
    expect(termProgress(start, end, "2027-01-05")).toEqual({ status: "after", totalWeeks: 20 });
  });

  it("is not moved by daylight saving changes", () => {
    // Brazil had DST until 2019; a term crossing a change still counts whole days.
    expect(termProgress("2018-10-01", "2018-11-30", "2018-11-30")).toMatchObject({ daysLeft: 0, percent: 100 });
  });
});
