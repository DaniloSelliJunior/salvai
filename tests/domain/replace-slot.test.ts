import { describe, expect, it } from "vitest";
import { generateLessons, type ScheduleSlotInput } from "@/domain/generate-lessons";
import { planSlotChange, previewSlotChange, type SlotChange } from "@/domain/replace-slot";

// Wednesday 2026-08-05 to Friday 2026-12-11: 18 Mondays, 08-10 to 12-07.
const term = { startDate: "2026-08-05", endDate: "2026-12-11" };

const slot = (values: Partial<ScheduleSlotInput> = {}): ScheduleSlotInput => ({
  id: "old",
  courseId: "c1",
  weekday: 1,
  startTime: "08:00",
  endTime: "10:00",
  location: "Sala 12",
  validFrom: null,
  validUntil: null,
  ...values,
});
const change = (values: Partial<SlotChange> = {}): SlotChange => ({
  validFrom: "2026-10-05",
  weekday: 1,
  startTime: "14:00",
  endTime: "16:00",
  location: "Sala 12",
  ...values,
});

describe("planSlotChange", () => {
  it("ends the old slot on the day before and starts the new one on the date", () => {
    expect(planSlotChange(slot(), change({ weekday: 3, location: "Lab 3" }), [], term)).toEqual({
      ok: true,
      oldValidUntil: "2026-10-04",
      next: { validFrom: "2026-10-05", validUntil: null, weekday: 3, startTime: "14:00", endTime: "16:00", location: "Lab 3" },
    });
  });

  it("gives the new slot the end of validity of the old one", () => {
    expect(planSlotChange(slot({ validUntil: "2026-11-30" }), change(), [], term)).toMatchObject({
      ok: true,
      next: { validUntil: "2026-11-30" },
    });
  });

  it("crosses a month and a year when finding the day before", () => {
    const long = { startDate: "2026-08-05", endDate: "2027-02-12" };
    expect(planSlotChange(slot(), change({ validFrom: "2027-01-01" }), [], long)).toMatchObject({ oldValidUntil: "2026-12-31" });
  });

  it.each([
    ["the term start", slot(), term.startDate],
    ["its own start of validity", slot({ validFrom: "2026-09-07" }), "2026-09-07"],
  ])("sends a change on the first day (%s) to Editar, and takes the next day", (_, old, firstDay) => {
    expect(planSlotChange(old, change({ validFrom: firstDay }), [], term)).toMatchObject({
      ok: false,
      reason: "first_day",
      field: "validFrom",
      message: expect.stringContaining("Use Editar"),
    });
    const nextDay = firstDay.slice(0, 8) + String(Number(firstDay.slice(8)) + 1).padStart(2, "0");
    expect(planSlotChange(old, change({ validFrom: nextDay }), [], term)).toMatchObject({ ok: true, oldValidUntil: firstDay });
  });

  it("refuses a date before the slot starts", () => {
    expect(planSlotChange(slot({ validFrom: "2026-09-07" }), change({ validFrom: "2026-09-01" }), [], term)).toMatchObject({
      ok: false,
      reason: "before_start",
      message: expect.stringContaining("07/09/2026"),
    });
  });

  it.each([
    ["the term end", slot(), "2026-12-11", "2026-12-12"],
    ["its end of validity", slot({ validUntil: "2026-11-30" }), "2026-11-30", "2026-12-01"],
  ])("takes a change on the last day (%s), and refuses the day after", (_, old, lastDay, after) => {
    expect(planSlotChange(old, change({ validFrom: lastDay }), [], term).ok).toBe(true);
    expect(planSlotChange(old, change({ validFrom: after }), [], term)).toMatchObject({
      ok: false,
      reason: "after_end",
      field: "validFrom",
    });
  });

  it("refuses when nothing changed; another place alone is a change", () => {
    const same = change({ startTime: "08:00", endTime: "10:00" });
    expect(planSlotChange(slot(), same, [], term)).toMatchObject({
      ok: false,
      reason: "unchanged",
      message: expect.stringContaining("Nada mudou"),
    });
    expect(planSlotChange(slot(), { ...same, location: null }, [], term).ok).toBe(true);
  });

  it("refuses a conflict with another slot of the course, only while both are valid", () => {
    const other = slot({ id: "other", startTime: "15:00", endTime: "17:00" });
    expect(planSlotChange(slot(), change(), [other], term)).toMatchObject({
      ok: false,
      reason: "conflict",
      field: "form",
      message: expect.stringContaining("segunda, 15:00–17:00"),
    });
    expect(planSlotChange(slot(), change(), [{ ...other, validUntil: "2026-10-04" }], term).ok).toBe(true);
    expect(planSlotChange(slot(), change(), [{ ...other, courseId: "c2" }], term).ok).toBe(true);
    // Inherited end: past it, the other slot may take the same hours.
    expect(planSlotChange(slot({ validUntil: "2026-10-31" }), change(), [{ ...other, validFrom: "2026-11-01" }], term).ok).toBe(true);
  });
});

describe("previewSlotChange", () => {
  it("counts the lessons on each side with generateLessons, without the holidays", () => {
    expect(previewSlotChange(slot(), change(), [], term, [])).toMatchObject({ ok: true, keptLessons: 8, newLessons: 10 });
    expect(previewSlotChange(slot(), change(), [], term, ["2026-09-07", "2026-10-12", "2026-11-02"])).toMatchObject({
      keptLessons: 7,
      newLessons: 8,
    });
    expect(previewSlotChange(slot({ validUntil: "2026-10-31" }), change(), [], term, [])).toMatchObject({ newLessons: 4 });
  });

  it("leaves only the new lesson on the day of the change", () => {
    const preview = previewSlotChange(slot(), change(), [], term, []);
    if (!preview.ok) throw new Error("expected ok");
    const lessons = generateLessons(
      term,
      [slot({ validUntil: preview.oldValidUntil }), { ...slot(), id: "new", ...preview.next }],
      [],
    );
    expect(lessons).toHaveLength(preview.keptLessons + preview.newLessons);
    expect(lessons.filter((lesson) => lesson.date === "2026-10-05")).toEqual([
      expect.objectContaining({ slotId: "new", startTime: "14:00" }),
    ]);
  });

  it("gives the refusal as it is", () => {
    expect(previewSlotChange(slot(), change({ validFrom: "2026-08-05" }), [], term, [])).toMatchObject({ ok: false, reason: "first_day" });
  });
});
