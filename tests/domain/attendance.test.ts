import { describe, expect, it } from "vitest";

import { type MarkedLesson, attendanceSummary, lessonHours } from "@/domain/attendance";

type Mark = "attended" | "absent" | "no_class" | null;
const TODAY = "2026-10-05";
const PAST = "2026-09-07";
const lessons = (count: number, mark: Mark, hours = 4): MarkedLesson[] => Array.from({ length: count }, () => ({ date: PAST, hours, mark }));
const partial = (absenceHours: number, hours = 4): MarkedLesson => ({ date: PAST, hours, mark: "partial", absenceHours });
const course = (list: MarkedLesson[], workloadHours = 60, minimumAttendance = 0.75) =>
  attendanceSummary({ workloadHours, minimumAttendance, lessons: list, today: TODAY });

describe("lessonHours", () => {
  it("rounds to the whole hour, half an hour up, at least 1", () => {
    expect(lessonHours("08:00", "12:00")).toBe(4);
    expect(lessonHours("08:00", "11:30")).toBe(4);
    expect(lessonHours("08:00", "11:20")).toBe(3);
    expect(lessonHours("07:30", "09:10")).toBe(2);
    expect(lessonHours("08:00", "08:20")).toBe(1);
  });
});

describe("attendanceSummary", () => {
  it("the example of docs/especificacao.md: 60 h and 75% give 15 h, 3 absences of 4 h", () => {
    expect(course(lessons(15, null))).toEqual({
      known: true,
      unmarkedPastLessons: 15,
      allowedHours: 15,
      missedHours: 0,
      hoursLeft: 15,
      typicalLessonHours: 4,
      allowedAbsences: 3,
      absencesLeft: 3,
      situation: "ok",
      attendance: 1,
    });
  });

  it("absent counts the whole lesson, partial only its hours, and at most the lesson", () => {
    expect(course([...lessons(12, "attended"), ...lessons(1, "absent"), partial(2)])).toMatchObject({
      missedHours: 6,
      hoursLeft: 9,
      absencesLeft: 2,
      attendance: 0.9,
      situation: "ok",
    });
    expect(course([partial(9)])).toMatchObject({ missedHours: 4 });
  });

  it("no_class is not an absence and does not change the workload, the limit or the typical length", () => {
    const without = course([...lessons(3, "attended"), ...lessons(1, "absent")]);
    expect(course([...lessons(3, "attended"), ...lessons(1, "absent"), ...lessons(5, "no_class", 2)])).toEqual(without);
  });

  it("a lesson without a mark is not an absence; past ones are counted, today included, future ones never", () => {
    const on = (date: string, mark: Mark = null): MarkedLesson => ({ date, hours: 4, mark });
    const list = [on("2026-09-28"), on("2026-10-05"), on("2026-10-06"), on("2026-12-01"), on("2026-09-21", "attended")];
    expect(course(list)).toMatchObject({ missedHours: 0, unmarkedPastLessons: 2, situation: "ok" });
  });

  it("the corrected hours win over the length of the slot", () => {
    const corrected: MarkedLesson = { date: PAST, hours: 4, hoursOverride: 3, mark: "absent" };
    expect(course([...lessons(5, null), corrected])).toMatchObject({ missedHours: 3, typicalLessonHours: 4 });
    expect(course([{ ...corrected, hoursOverride: null }])).toMatchObject({ missedHours: 4 });
    expect(course([{ date: PAST, hours: 4, hoursOverride: 2, mark: "partial", absenceHours: 3 }])).toMatchObject({ missedHours: 2 });
    expect(course(lessons(4, null).map((lesson) => ({ ...lesson, hoursOverride: 2 })))).toMatchObject({ typicalLessonHours: 2, allowedAbsences: 7 });
  });

  it("goes from ok to at the limit to exceeded", () => {
    expect(course([...lessons(12, null), ...lessons(2, "absent")])).toMatchObject({ situation: "ok", absencesLeft: 1 });
    // 3 h left: no room for another lesson of 4 h.
    expect(course([...lessons(12, null), ...lessons(3, "absent")])).toMatchObject({ situation: "at_limit", hoursLeft: 3, absencesLeft: 0 });
    // Exactly 15 h is still within the limit.
    expect(course([...lessons(12, null), ...lessons(3, "absent"), partial(3)])).toMatchObject({
      situation: "at_limit",
      hoursLeft: 0,
      attendance: 0.75,
    });
    expect(course([...lessons(12, null), ...lessons(4, "absent")])).toMatchObject({
      situation: "exceeded",
      missedHours: 16,
      hoursLeft: 0,
      absencesLeft: 0,
    });
  });

  it("uses the most common length; in a tie, the longest", () => {
    expect(course([...lessons(10, null, 2), ...lessons(3, null, 4)])).toMatchObject({ typicalLessonHours: 2, allowedAbsences: 7 });
    expect(course([...lessons(3, null, 2), ...lessons(3, null, 4)])).toMatchObject({ typicalLessonHours: 4, allowedAbsences: 3 });
  });

  it("does not lose an absence to floating point", () => {
    expect(course(lessons(5, null, 2), 60, 0.9)).toMatchObject({ allowedHours: 6, allowedAbsences: 3 });
  });

  it("without lessons it knows the hours, not the number of absences", () => {
    expect(course([])).toMatchObject({ allowedHours: 15, typicalLessonHours: null, allowedAbsences: null, absencesLeft: null, situation: "ok" });
  });

  it("does not guess without the workload or the minimum attendance", () => {
    expect(attendanceSummary({ workloadHours: null, minimumAttendance: 0.75, lessons: [...lessons(3, "absent"), ...lessons(2, null)], today: TODAY })).toEqual({
      known: false,
      missing: ["workloadHours"],
      unmarkedPastLessons: 2,
    });
    expect(attendanceSummary({ workloadHours: 60, minimumAttendance: null, lessons: [], today: TODAY })).toEqual({
      known: false,
      missing: ["minimumAttendance"],
      unmarkedPastLessons: 0,
    });
  });
});
