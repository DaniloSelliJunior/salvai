import { describe, expect, it } from "vitest";
import { describeSlot, findSlotConflict, slotName, slotsConflict, type SlotTimes } from "../../src/domain/slot-conflict";

// Wednesday 2026-08-05 to Friday 2026-12-11, as in generate-lessons.test.ts.
const term = { startDate: "2026-08-05", endDate: "2026-12-11" };

const slot = (values: Partial<SlotTimes> = {}): SlotTimes => ({
  courseId: "calc",
  weekday: 1,
  startTime: "08:00",
  endTime: "10:00",
  validFrom: null,
  validUntil: null,
  ...values,
});

describe("slotsConflict", () => {
  it("flags the same course, day and hours", () => {
    expect(slotsConflict(slot(), slot(), term)).toBe(true);
  });

  it("flags hours that cross only in part", () => {
    expect(slotsConflict(slot(), slot({ startTime: "09:30", endTime: "11:00" }), term)).toBe(true);
    expect(slotsConflict(slot(), slot({ startTime: "08:30", endTime: "09:00" }), term)).toBe(true);
  });

  it("accepts hours that only touch", () => {
    expect(slotsConflict(slot(), slot({ startTime: "10:00", endTime: "12:00" }), term)).toBe(false);
    expect(slotsConflict(slot(), slot({ startTime: "06:00", endTime: "08:00" }), term)).toBe(false);
  });

  it("accepts another weekday or another course", () => {
    expect(slotsConflict(slot(), slot({ weekday: 2 }), term)).toBe(false);
    expect(slotsConflict(slot(), slot({ courseId: "phys" }), term)).toBe(false);
  });

  it("treats an empty validity as the whole term", () => {
    expect(slotsConflict(slot(), slot({ validFrom: "2026-10-05" }), term)).toBe(true);
    expect(slotsConflict(slot({ validUntil: "2026-09-01" }), slot(), term)).toBe(true);
  });

  it("accepts a schedule change from a date (old until the day before, new from the date)", () => {
    const old = slot({ validUntil: "2026-10-04" });
    const changed = slot({ validFrom: "2026-10-05" });
    expect(slotsConflict(old, changed, term)).toBe(false);
  });

  it("flags a change whose validities share a day", () => {
    const old = slot({ validUntil: "2026-10-05" });
    const changed = slot({ validFrom: "2026-10-05" });
    expect(slotsConflict(old, changed, term)).toBe(true);
  });

  it("only compares the part of each validity inside the term", () => {
    // Both reach before the term start, but only one of them enters the term.
    const before = slot({ validFrom: "2026-07-01", validUntil: "2026-08-01" });
    expect(slotsConflict(before, slot({ validUntil: "2026-08-04" }), term)).toBe(false);
    expect(slotsConflict(before, slot(), term)).toBe(false);
  });

  it("is symmetric", () => {
    const a = slot({ validFrom: "2026-09-01", validUntil: "2026-09-30" });
    const b = slot({ startTime: "09:00", endTime: "11:00", validFrom: "2026-09-30" });
    expect(slotsConflict(a, b, term)).toBe(true);
    expect(slotsConflict(b, a, term)).toBe(true);
  });
});

describe("findSlotConflict", () => {
  it("returns the first conflicting slot, keeping its extra fields", () => {
    const existing = [
      { ...slot({ weekday: 3 }), id: "wed" },
      { ...slot({ startTime: "09:00", endTime: "11:00" }), id: "mon" },
    ];
    expect(findSlotConflict(slot(), existing, term)?.id).toBe("mon");
    expect(findSlotConflict(slot({ weekday: 5 }), existing, term)).toBeUndefined();
  });
});

describe("describeSlot", () => {
  it("names day, hours and validity in Portuguese", () => {
    expect(describeSlot(slot())).toBe("segunda, 08:00–10:00, o semestre inteiro");
    expect(describeSlot(slot({ weekday: 2, validFrom: "2026-10-05" }))).toBe(
      "terça, 08:00–10:00, de 05/10/2026 até o fim do semestre",
    );
    expect(describeSlot(slot({ weekday: 7, validUntil: "2026-10-04" }))).toBe(
      "domingo, 08:00–10:00, do início do semestre até 04/10/2026",
    );
  });
});

it("slotName is short, and says the validity only when there is one", () => {
  const slot = { weekday: 1, startTime: "08:00", endTime: "10:00", validFrom: null, validUntil: null };
  expect(slotName(slot)).toBe("segunda, 08:00–10:00");
  expect(slotName({ ...slot, validFrom: "2026-10-05" })).toBe("segunda, 08:00–10:00, de 05/10/2026 até o fim do semestre");
});
