import { expect, it } from "vitest";
import { calendarHref } from "@/lib/calendar-href";

it("keeps the view and the date in the URL, week being the default", () => {
  expect(calendarHref("t1", "week", "2027-04-20")).toBe("/terms/t1/calendar?date=2027-04-20");
  expect(calendarHref("t1", "month", "2027-04-01")).toBe("/terms/t1/calendar?view=month&date=2027-04-01");
});
