import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteTermAction, updateTermAction } from "@/actions/terms";
import { createAssessment, createScheduleSlot } from "@/db/calendar";
import type { Db } from "@/db/open";
import { assessments, courses, events, lessons, scheduleSlots, terms, users } from "@/db/schema";
import { termContents } from "@/db/term-edits";
import { seed } from "../helpers/seed";
import { createTestDb } from "../helpers/test-db";

const shared = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/db", () => ({ getDb: async () => shared.db }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// As in Next, redirect() never returns.
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
}));

const DONE = { errors: {}, done: true };
const NOT_FOUND = { errors: { form: "Não encontrado. Recarregue a página." } };
const TABLES = [terms, courses, scheduleSlots, lessons, assessments, events];

let ctx: ReturnType<typeof createTestDb>;
let s: ReturnType<typeof seed>;
let term: ReturnType<ReturnType<typeof seed>["term"]>;
beforeEach(() => {
  ctx = createTestDb();
  shared.db = ctx.db;
  s = seed(ctx.db);
  term = s.term("2026/2", "2026-08-03", "2026-12-18"); // Monday to Friday
});
afterEach(() => ctx.cleanup());

const all = () => TABLES.map((table) => ctx.db.select().from(table).all());
const dates = () => ctx.db.select().from(lessons).all().map((lesson) => lesson.date).sort();
const row = () => ctx.db.select().from(terms).where(eq(terms.id, term.id)).get();
const giveAway = () => {
  const colleague = ctx.db.insert(users).values({ name: "Colega" }).returning().get().id;
  ctx.db.update(terms).set({ userId: colleague }).run();
};
function save(name: string, startDate: string, endDate: string, confirmed = false) {
  const form = new FormData();
  form.set("name", name);
  form.set("startDate", startDate);
  form.set("endDate", endDate);
  if (confirmed) form.set("confirmLostMarks", "true");
  return updateTermAction(term.id, { errors: {} }, form);
}

const monday = { weekday: 1, startTime: "08:00", endTime: "10:00", location: null, validFrom: null, validUntil: null };
// Mondays, an exam on 07/12, another without a date, and a holiday on 08/12.
function fill() {
  const course = s.course(term.id);
  createScheduleSlot(ctx.db, course, monday);
  createAssessment(ctx.db, course, { name: "P1", kind: "exam", date: "2026-12-07", weight: 0.5 });
  createAssessment(ctx.db, course, { name: "P2", kind: "exam", date: null, weight: 0.5 });
  s.holiday(term.id, "2026-12-08");
  return course;
}
const mark = (date: string) => ctx.db.update(lessons).set({ attendance: "attended" }).where(eq(lessons.date, date)).run();

describe("updateTermAction", () => {
  it("only the name: asks nothing and touches no lesson", async () => {
    fill();
    mark("2026-12-14");
    const [, ...before] = all();
    expect(await save(" Segundo de 2026 ", term.startDate, term.endDate)).toEqual(DONE);
    expect(row()).toMatchObject({ name: "Segundo de 2026", nameKey: "segundo de 2026" });
    expect(all().slice(1)).toEqual(before);
  });

  it("longer: adds the lessons and keeps the others, without asking", async () => {
    fill();
    const before = ctx.db.select().from(lessons).all();
    expect(await save("2026/2", "2026-07-27", "2026-12-21")).toEqual(DONE);
    expect(dates()).toEqual(["2026-07-27", ...before.map((lesson) => lesson.date).sort(), "2026-12-21"]);
    expect(ctx.db.select().from(lessons).all()).toEqual(expect.arrayContaining(before));
  });

  it("shorter: counts first and changes nothing; confirmed, only the lessons outside go", async () => {
    fill();
    mark("2026-12-14");
    mark("2026-08-03"); // stays
    const before = all();
    expect(await save("2026/2", "2026-08-03", "2026-12-04")).toEqual({
      errors: {
        form: "2 aulas deixam de existir (1 com presença marcada). 1 avaliação e 1 feriado ficam fora do semestre, mas continuam no app. Nada foi alterado ainda.",
      },
      needsConfirmation: true,
      lostMarks: 1,
    });
    expect(all()).toEqual(before);

    expect(await save("2026/2", "2026-08-03", "2026-12-04", true)).toEqual(DONE);
    expect(row()).toMatchObject({ endDate: "2026-12-04" });
    expect(dates().at(-1)).toBe("2026-11-30");
    expect(ctx.db.select().from(lessons).where(eq(lessons.date, "2026-08-03")).get()?.attendance).toBe("attended");
    expect(ctx.db.select().from(assessments).all()).toEqual(before[4]);
    expect(ctx.db.select().from(events).all()).toEqual(before[5]);

    // What is already outside does not leave again.
    expect((await save("2026/2", "2026-08-03", "2026-11-27")).errors.form).toBe(
      "1 aula deixa de existir. Nada foi alterado ainda.",
    );
  });

  it("nothing typed would be lost: a neutral question", async () => {
    fill();
    expect(await save("2026/2", "2026-08-10", "2026-12-18")).toMatchObject({
      needsConfirmation: true,
      lostMarks: 0,
      question: { title: "Mudar as datas do semestre?", confirm: "Salvar mesmo assim" },
    });
  });

  it("refuses bad dates, a name in use and a term of another user", async () => {
    s.term("2027/1", "2027-02-01", "2027-07-01");
    const before = all();
    expect((await save("2026/2", "2026-12-18", "2026-08-03")).errors.endDate).toBeTruthy();
    expect((await save("2026/2", "2026-02-30", "2026-08-03")).errors.startDate).toBeTruthy();
    expect((await save("2027/1", "2026-08-03", "2026-12-18")).errors.name).toBe("Você já tem um semestre com esse nome.");
    expect(all()).toEqual(before);
    giveAway();
    expect(await save("Meu", "2026-08-03", "2026-12-18", true)).toEqual(NOT_FOUND);
    expect(row()?.name).toBe("2026/2");
  });

  it("refuses dates that would bring back a class at the same time as another", async () => {
    const course = s.course(term.id);
    createScheduleSlot(ctx.db, course, { ...monday, validFrom: "2026-12-14" });
    await save("2026/2", "2026-08-03", "2026-12-11", true); // the slot is now outside
    expect(createScheduleSlot(ctx.db, course, { ...monday, startTime: "09:00", endTime: "11:00" })).toMatchObject({ ok: true });
    const before = all();
    expect((await save("2026/2", "2026-08-03", "2026-12-18", true)).errors.form).toMatch(
      /^Com estas datas, dois horários de Cálculo ficam ao mesmo tempo: segunda, 08:00–10:00.*; e segunda, 09:00–11:00/,
    );
    expect(all()).toEqual(before);
  });

  it("the recalculation fails: the dates do not change either", async () => {
    fill();
    const before = all();
    ctx.db.$client.exec("CREATE TRIGGER fail BEFORE DELETE ON lessons BEGIN SELECT RAISE(ABORT, 'boom'); END");
    await expect(save("2026/2", "2026-08-03", "2026-12-04", true)).rejects.toThrow("boom");
    expect(all()).toEqual(before);
  });
});

describe("deleteTermAction", () => {
  it("an empty term goes with its holidays, and only it", async () => {
    const other = s.term("2027/1", "2027-02-01", "2027-07-01");
    const kept = s.holiday(other.id, "2027-04-21");
    s.holiday(term.id, "2026-09-07");
    s.holiday(term.id, "2026-10-12");
    expect(termContents(ctx.db, term.id)).toEqual({ empty: true, holidays: 2 });
    await expect(deleteTermAction(term.id)).rejects.toThrow("redirect /");
    expect(ctx.db.select().from(terms).all()).toEqual([other]);
    expect(ctx.db.select().from(events).all()).toEqual([kept]);
  });

  it("refuses with a course or with a file, even if the button was on the screen", async () => {
    s.holiday(term.id, "2026-09-07");
    const refused = { errors: { form: "Este semestre tem disciplinas ou arquivos. Apague-os antes." } };
    const file = s.material(term.id);
    expect(termContents(ctx.db, term.id).empty).toBe(false);
    expect(await deleteTermAction(term.id)).toEqual(refused);
    ctx.db.$client.prepare("DELETE FROM materials WHERE id = ?").run(file.id);
    s.course(term.id);
    expect(await deleteTermAction(term.id)).toEqual(refused);
    expect(ctx.db.select().from(events).all()).toHaveLength(1);
  });

  it("a term of another user is not found; a failure at the last step changes nothing", async () => {
    s.holiday(term.id, "2026-09-07");
    const before = all();
    ctx.db.$client.exec("CREATE TRIGGER fail BEFORE DELETE ON terms BEGIN SELECT RAISE(ABORT, 'boom'); END");
    await expect(deleteTermAction(term.id)).rejects.toThrow("boom");
    expect(all()).toEqual(before);
    giveAway();
    expect(await deleteTermAction(term.id)).toEqual(NOT_FOUND);
    expect(await deleteTermAction("x")).toEqual(NOT_FOUND);
    expect(ctx.db.select().from(terms).all()).toHaveLength(1);
  });
});
