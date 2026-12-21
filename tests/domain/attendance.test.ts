import { describe, expect, it } from "vitest";

import { type MarkedLesson, attendanceSummary, lessonHours } from "@/domain/attendance";

type Mark = "attended" | "absent" | "no_class" | null;
const lessons = (count: number, mark: Mark, hours = 4): MarkedLesson[] => Array.from({ length: count }, () => ({ hours, mark }));
const partial = (absenceHours: number, hours = 4): MarkedLesson => ({ hours, mark: "partial", absenceHours });
const course = (list: MarkedLesson[], workloadHours = 60, minimumAttendance = 0.75) =>
  attendanceSummary({ workloadHours, minimumAttendance, lessons: list });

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
  it("the example of AGENTS.md: 60 h and 75% give 15 h, 3 absences of 4 h", () => {
    expect(course(lessons(15, null))).toEqual({
      known: true,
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
    expect(attendanceSummary({ workloadHours: null, minimumAttendance: 0.75, lessons: lessons(3, "absent") })).toEqual({
      known: false,
      missing: ["workloadHours"],
    });
    expect(attendanceSummary({ workloadHours: 60, minimumAttendance: null, lessons: [] })).toEqual({
      known: false,
      missing: ["minimumAttendance"],
    });
  });
});
