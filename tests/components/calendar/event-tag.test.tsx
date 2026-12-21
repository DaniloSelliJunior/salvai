// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { type CalendarEvent, eventLabel } from "@/components/calendar/event-tag";
import { MonthGrid } from "@/components/calendar/month-grid";
import { WeekCard } from "@/components/calendar/week-list";
import { WeekTable } from "@/components/calendar/week-table";
import type { CalendarDay } from "@/domain/calendar-views";

afterEach(cleanup);

const event = (id: string, courseId: string | null, extra: Partial<CalendarEvent> = {}): CalendarEvent => ({
  type: "event",
  id,
  date: "2026-12-14",
  kind: "exam",
  title: "P1",
  courseId,
  weight: null,
  ...extra,
});
// The same position on purpose: the two courses have the same color.
const courses = new Map([
  ["cd", { name: "Cálculo Diferencial", position: 0 }],
  ["aed", { name: "Algoritmos e Estruturas de Dados", position: 0 }],
]);
const day: CalendarDay = { date: "2026-12-14", weekday: 1, inTerm: true, isToday: false, holiday: null };
const twoP1 = [event("a", "cd"), event("b", "aed")];

const month = (events: CalendarEvent[]) =>
  render(
    <MonthGrid
      termId="t"
      courses={courses}
      month={{ label: "Dezembro de 2026", weeks: [[{ ...day, inMonth: true, lessons: [], events }]] } as never}
    />,
  );

describe("exams and assignments in the month", () => {
  it("shows the course initials and the name, and says the full course name", () => {
    month([event("a", "cd")]);
    expect(screen.getByText("CD")).toBeTruthy();
    expect(screen.getByText("P1")).toBeTruthy();
    expect(screen.getByText("Prova P1, Cálculo Diferencial")).toBeTruthy();
  });

  it("the link of the day reads the date and the exams, not the initials", () => {
    month([event("a", "cd"), event("c", "aed", { kind: "assignment", title: "T1" })]);
    const name = screen.getByRole("link", { name: /14\/12.*abrir a semana/ });
    expect(within(name).getByText("AED")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Prova P1, Cálculo Diferencial/ })).toBe(name);
    expect(screen.getByRole("link", { name: /Trabalho T1, Algoritmos e Estruturas de Dados/ })).toBe(name);
    expect(screen.queryByRole("link", { name: /\bCD\b/ })).toBeNull();
  });

  it("tells two P1 apart without the color", () => {
    month(twoP1);
    const tags = screen.getAllByText("P1").map((name) => name.parentElement!);
    expect(tags[0].className).toBe(tags[1].className);
    expect(within(tags[0]).getByText("CD")).toBeTruthy();
    expect(within(tags[1]).getByText("AED")).toBeTruthy();
    expect(tags.map((tag) => tag.title)).toEqual([
      "Prova P1, Cálculo Diferencial",
      "Prova P1, Algoritmos e Estruturas de Dados",
    ]);
  });

  it("does not repeat the kind when the name already has it", () => {
    expect(eventLabel({ kind: "exam", title: "Prova substitutiva" }, "Cálculo")).toBe("Prova substitutiva, Cálculo");
    expect(eventLabel({ kind: "assignment", title: "Prova oral" }, "Cálculo")).toBe("Trabalho Prova oral, Cálculo");
  });

  it("an event without a course has no initials", () => {
    month([event("a", null, { kind: "other", title: "Semana acadêmica" })]);
    expect(screen.getByText("Evento Semana acadêmica")).toBeTruthy();
    expect(screen.queryByText("CD")).toBeNull();
  });
});

describe("exams and assignments in the week", () => {
  it("the table shows the initials of each course", () => {
    render(
      <WeekTable
        courses={courses}
        week={{ label: "14/12 a 20/12", days: [day], rows: [], events: [{ date: day.date, events: twoP1 }] } as never}
      />,
    );
    for (const text of ["CD", "AED", "Prova P1, Cálculo Diferencial", "Prova P1, Algoritmos e Estruturas de Dados"])
      expect(screen.getByText(text)).toBeTruthy();
  });

  it("the list on the phone too, with the full name in text", () => {
    render(
      <WeekCard
        courses={courses}
        today="2026-12-15"
        week={{ start: "2026-12-14", end: "2026-12-20", isCurrent: true, days: [{ date: day.date, weekday: 1, entries: twoP1 }] }}
      />,
    );
    for (const text of ["CD", "AED", "Cálculo Diferencial", "Algoritmos e Estruturas de Dados"])
      expect(screen.getByText(text)).toBeTruthy();
  });
});
