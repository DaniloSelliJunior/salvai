// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CalendarToolbar } from "@/components/calendar/calendar-toolbar";

afterEach(cleanup);

const base = {
  termId: "t1",
  date: "2027-04-20",
  today: "2027-04-20",
  previous: "2027-04-12",
  next: "2027-04-26",
};

describe("CalendarToolbar", () => {
  it("links each control to the URL of its view and date", () => {
    render(<CalendarToolbar {...base} view="week" label="19/04 a 25/04" isCurrent />);
    expect(screen.getByRole("link", { name: "Semana" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Mês" }).getAttribute("aria-current")).toBeNull();
    expect(screen.getByRole("link", { name: "Mês" }).getAttribute("href")).toBe("/terms/t1/calendar?view=month&date=2027-04-20");
    expect(screen.getByRole("link", { name: "Semana anterior" }).getAttribute("href")).toBe("/terms/t1/calendar?date=2027-04-12");
    expect(screen.getByRole("link", { name: "Próxima semana" }).getAttribute("href")).toBe("/terms/t1/calendar?date=2027-04-26");
    expect(screen.getByRole("link", { name: "Hoje" }).getAttribute("href")).toBe("/terms/t1/calendar?date=2027-04-20");
    expect(screen.getByText("Esta semana")).toBeTruthy();
  });

  it("moves month by month in the month view, without 'Esta semana'", () => {
    render(
      <CalendarToolbar
        {...base}
        view="month"
        label="Abril de 2027"
        isCurrent={false}
        previous="2027-03-01"
        next="2027-05-01"
        today="2027-06-02"
      />,
    );
    expect(screen.getByRole("link", { name: "Mês" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Mês anterior" }).getAttribute("href")).toBe("/terms/t1/calendar?view=month&date=2027-03-01");
    expect(screen.getByRole("link", { name: "Próximo mês" }).getAttribute("href")).toBe("/terms/t1/calendar?view=month&date=2027-05-01");
    expect(screen.getByRole("link", { name: "Hoje" }).getAttribute("href")).toBe("/terms/t1/calendar?view=month&date=2027-06-02");
    expect(screen.queryByText("Esta semana")).toBeNull();
  });
});
