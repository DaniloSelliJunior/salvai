import { and, eq, isNotNull } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addNationalHolidaysAction,
  createHolidayAction,
  deleteSlotAction,
  replaceSlotAction,
  updateHolidayAction,
  updateSlotAction,
} from "@/actions/calendar";
import { createHoliday, createScheduleSlot, listCourseSlots, listTermHolidays } from "@/db/calendar";
import { countMarkedLessonsLostByHoliday, countMarkedLessonsLostBySlotChange } from "@/db/lost-marks";
import type { Db } from "@/db/open";
import { lessons } from "@/db/schema";
import { seed } from "../helpers/seed";
import { createTestDb } from "../helpers/test-db";

const shared = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/db", () => ({ getDb: async () => shared.db }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

let ctx: ReturnType<typeof createTestDb>;
beforeEach(() => {
  ctx = createTestDb();
  shared.db = ctx.db;
});
afterEach(() => ctx.cleanup());

const START = { errors: {} };
const DONE = { errors: {}, done: true };
const asks = (lostMarks: number) => ({ errors: { form: expect.any(String) }, needsConfirmation: true, lostMarks });

// Mondays 08:00 from 2026-08-10 to 2026-12-07; marks on 07/09, 05/10 and 12/10.
function setup(marks = ["2026-09-07", "2026-10-05", "2026-10-12"]) {
  const s = seed(ctx.db);
  const term = s.term();
  const course = s.course(term.id);
  const base = { weekday: 1, startTime: "08:00", endTime: "10:00", location: null, validFrom: null, validUntil: null };
  const created = createScheduleSlot(ctx.db, course, base);
  if (!created.ok) throw new Error("expected ok");
  const slot = created.value;
  for (const date of marks) ctx.db.update(lessons).set({ attendance: "absent" }).where(eq(lessons.date, date)).run();

  const form = (values: Record<string, string>, confirm?: boolean) => {
    const data = new FormData();
    for (const [name, value] of Object.entries(values)) data.set(name, value);
    if (confirm) data.set("confirmLostMarks", "true");
    return data;
  };
  const marked = () =>
    ctx.db
      .select({ date: lessons.date })
      .from(lessons)
      .where(and(eq(lessons.slotId, slot.id), isNotNull(lessons.attendance)))
      .orderBy(lessons.date)
      .all()
      .map((lesson) => lesson.date);
  return { term, course, slot, form, marked };
}

const change = (validFrom: string) => ({ validFrom, weekday: "3", startTime: "14:00", endTime: "16:00", location: "" });

describe("replaceSlotAction", () => {
  it("applies directly when no mark is lost", async () => {
    const { course, slot, form, marked } = setup();
    expect(await replaceSlotAction(course.id, slot.id, START, form(change("2026-10-13")))).toEqual(DONE);
    expect(marked()).toHaveLength(3);
  });

  it("asks first, changing nothing, and applies with the confirmation", async () => {
    const { course, slot, form, marked } = setup();
    const answer = await replaceSlotAction(course.id, slot.id, START, form(change("2026-10-05")));
    expect(answer).toEqual(asks(2));
    expect(answer.errors.form).toBe("Esta mudança apagaria as marcas de presença de 2 aulas. Nada foi alterado.");
    expect(listCourseSlots(ctx.db, course.id)).toMatchObject([{ validUntil: null, lessonCount: 18 }]);
    expect(marked()).toHaveLength(3);

    expect(await replaceSlotAction(course.id, slot.id, START, form(change("2026-10-05"), true))).toEqual(DONE);
    expect(listCourseSlots(ctx.db, course.id)).toHaveLength(2);
    expect(marked()).toEqual(["2026-09-07"]);
  });

  it("the confirmation does not skip the other checks", async () => {
    const { course, slot, form } = setup();
    const answer = await replaceSlotAction(course.id, slot.id, START, form(change("2026-08-05"), true));
    expect(answer.errors.validFrom).toContain("Use Editar");
    expect(answer.needsConfirmation).toBeUndefined();
  });
});

describe("updateSlotAction", () => {
  const same = { weekday: "1", startTime: "08:00", endTime: "10:00", location: "", validFrom: "", validUntil: "" };

  it("a new time keeps the lessons; a new weekday asks first", async () => {
    const { course, slot, form, marked } = setup();
    const send = (values: object, confirm?: boolean) => updateSlotAction(course.id, slot.id, START, form({ ...same, ...values }, confirm));
    expect(await send({ startTime: "09:00", endTime: "11:00" })).toEqual(DONE);
    expect(await send({ weekday: "2" })).toEqual(asks(3));
    expect(marked()).toHaveLength(3);
    expect(await send({ weekday: "2" }, true)).toEqual(DONE);
    expect(marked()).toEqual([]);
  });
});

describe("deleteSlotAction", () => {
  it("removes directly without marks", async () => {
    const { course, slot } = setup([]);
    expect(await deleteSlotAction(course.id, slot.id)).toEqual(DONE);
    expect(listCourseSlots(ctx.db, course.id)).toEqual([]);
  });

  it("asks first, changing nothing, and removes with the confirmation", async () => {
    const { course, slot, marked } = setup();
    expect(await deleteSlotAction(course.id, slot.id)).toEqual(asks(3));
    // Only a real `true` confirms: the argument comes from the browser.
    expect(await deleteSlotAction(course.id, slot.id, "true" as never)).toEqual(asks(3));
    expect(marked()).toHaveLength(3);
    expect(await deleteSlotAction(course.id, slot.id, true)).toEqual(DONE);
    expect(listCourseSlots(ctx.db, course.id)).toEqual([]);
  });
});

describe("corrected hours", () => {
  const setHours = (...dates: string[]) => {
    for (const date of dates) ctx.db.update(lessons).set({ hoursOverride: 3 }).where(eq(lessons.date, date)).run();
  };
  const corrected = () =>
    ctx.db.select({ date: lessons.date }).from(lessons).where(isNotNull(lessons.hoursOverride)).orderBy(lessons.date).all().map((lesson) => lesson.date);
  const sentence = (what: string) => `Esta mudança apagaria ${what}. Nada foi alterado.`;
  const ONE = sentence("a marca de presença ou as horas corrigidas de 1 aula");

  it("replacing: a lesson with only corrected hours counts", async () => {
    const { course, slot, form } = setup([]);
    setHours("2026-10-05");
    const answer = await replaceSlotAction(course.id, slot.id, START, form(change("2026-10-05")));
    expect(answer).toEqual({ errors: { form: ONE }, needsConfirmation: true, lostMarks: 1 });
    expect(listCourseSlots(ctx.db, course.id)).toHaveLength(1);
    expect(corrected()).toEqual(["2026-10-05"]);
    expect(await replaceSlotAction(course.id, slot.id, START, form(change("2026-10-05"), true))).toEqual(DONE);
    expect(corrected()).toEqual([]);
  });

  it("replacing: corrected hours before the date stay, so it applies directly", async () => {
    const { course, slot, form } = setup([]);
    setHours("2026-09-07");
    expect(await replaceSlotAction(course.id, slot.id, START, form(change("2026-10-05")))).toEqual(DONE);
    expect(corrected()).toEqual(["2026-09-07"]);
  });

  it("replacing: a mark and corrected hours in the same lesson count once", async () => {
    const { course, slot, form } = setup(["2026-10-05"]);
    setHours("2026-10-05");
    const answer = await replaceSlotAction(course.id, slot.id, START, form(change("2026-10-05")));
    expect(answer).toEqual({ errors: { form: ONE }, needsConfirmation: true, lostMarks: 1 });
  });

  it("replacing: neither mark nor hours, nothing to ask", async () => {
    const { course, slot, form } = setup([]);
    expect(await replaceSlotAction(course.id, slot.id, START, form(change("2026-10-05")))).toEqual(DONE);
  });

  it("removing: counts marks, hours and both, each lesson once", async () => {
    const { course, slot } = setup(["2026-09-07", "2026-10-05"]);
    setHours("2026-10-05", "2026-10-12");
    const answer = await deleteSlotAction(course.id, slot.id);
    expect(answer).toEqual(asks(3));
    expect(answer.errors.form).toBe(sentence("as marcas de presença ou as horas corrigidas de 3 aulas"));
    expect(corrected()).toHaveLength(2);
    expect(await deleteSlotAction(course.id, slot.id, true)).toEqual(DONE);
  });

  it("holiday: asks on the day of the corrected hours, not on another", async () => {
    const { term, form } = setup([]);
    setHours("2026-09-07");
    expect(await createHolidayAction(term.id, START, form({ title: "Recesso", date: "2026-08-10" }))).toEqual(DONE);
    const day = { title: "Independência", date: "2026-09-07" };
    expect((await createHolidayAction(term.id, START, form(day))).errors.form).toBe(ONE);
    expect(corrected()).toEqual(["2026-09-07"]);
    expect(await createHolidayAction(term.id, START, form(day, true))).toEqual(DONE);
    expect(corrected()).toEqual([]);
  });
});

describe("holidays", () => {
  it("creating: directly without marks that day, asking with one", async () => {
    const { term, form, marked } = setup();
    expect(await createHolidayAction(term.id, START, form({ title: "Recesso", date: "2026-08-10" }))).toEqual(DONE);
    const answer = await createHolidayAction(term.id, START, form({ title: "Independência", date: "2026-09-07" }));
    expect(answer).toEqual(asks(1));
    expect(answer.errors.form).toContain("a marca de presença de 1 aula.");
    expect(listTermHolidays(ctx.db, term.id)).toHaveLength(1);

    expect(await createHolidayAction(term.id, START, form({ title: "Independência", date: "2026-09-07" }, true))).toEqual(DONE);
    expect(marked()).toEqual(["2026-10-05", "2026-10-12"]);
  });

  it("the national ones are counted together and added all or none", async () => {
    const { term, form, marked } = setup();
    const data = (confirm?: boolean) => {
      const both = form({}, confirm);
      both.append("date", "2026-09-07");
      both.append("date", "2026-10-12");
      return both;
    };
    expect(await addNationalHolidaysAction(term.id, START, data())).toEqual(asks(2));
    expect(listTermHolidays(ctx.db, term.id)).toHaveLength(0);
    expect(await addNationalHolidaysAction(term.id, START, data(true))).toEqual(DONE);
    expect(marked()).toEqual(["2026-10-05"]);
  });

  it("editing: a new title is direct; a new date over a mark asks and keeps the old date", async () => {
    const { term, form } = setup();
    const holiday = createHoliday(ctx.db, term.id, { title: "Recesso", date: "2026-08-10" });
    const send = (title: string, date: string, confirm?: boolean) =>
      updateHolidayAction(term.id, holiday.id, START, form({ title, date }, confirm));
    expect(await send("Semana de recepção", "2026-08-10")).toEqual(DONE);
    expect(await send("Outro", "2026-10-05")).toEqual(asks(1));
    expect(listTermHolidays(ctx.db, term.id)).toMatchObject([{ title: "Semana de recepção", date: "2026-08-10" }]);
    expect(await send("Outro", "2026-10-05", true)).toEqual(DONE);
  });
});

it("the counts change nothing", () => {
  const { term, slot, marked } = setup();
  ctx.db.transaction((tx) => {
    expect(countMarkedLessonsLostBySlotChange(tx, term.id, slot.id, { validUntil: "2026-10-04" }).lessons).toBe(2);
    expect(countMarkedLessonsLostBySlotChange(tx, term.id, slot.id, {}).lessons).toBe(0);
    expect(countMarkedLessonsLostByHoliday(tx, term.id, ["2026-09-07", "2026-09-08"]).lessons).toBe(1);
  });
  expect(marked()).toHaveLength(3);
});
