import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLessonHoursAction, setLessonMarkAction } from "@/actions/attendance";
import type { Db } from "@/db/open";
import { lessons, users } from "@/db/schema";
import { seed } from "../helpers/seed";
import { createTestDb } from "../helpers/test-db";

const shared = vi.hoisted(() => ({ db: undefined as Db | undefined, userId: "" }));
vi.mock("@/db", () => ({ getDb: async () => shared.db }));
vi.mock("@/db/users", async (original) => ({
  ...(await original<typeof import("@/db/users")>()),
  getCurrentUser: async () => ({ id: shared.userId }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const TODAY = "2026-09-14"; // a Monday
let ctx: ReturnType<typeof createTestDb>;
let s: ReturnType<typeof seed>;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 8, 14, 22, 0) });
  vi.mocked(revalidatePath).mockClear();
  ctx = createTestDb();
  s = seed(ctx.db);
  shared.db = ctx.db;
  shared.userId = s.userId;
});
afterEach(() => {
  ctx.cleanup();
  vi.useRealTimers();
});

const DONE = { errors: {}, done: true };
const GONE = { errors: { form: "Não encontrado. Recarregue a página." } };

// A 4-hour lesson (08:00-12:00) on the given date.
function setup(date = TODAY) {
  const term = s.term();
  const course = s.course(term.id);
  const slot = s.slot(course.id, { endTime: "12:00" });
  const { id } = ctx.db.insert(lessons).values({ courseId: course.id, slotId: slot.id, date }).returning().get();
  const row = () => {
    const { attendance, absenceHours, hoursOverride } = ctx.db.select().from(lessons).where(eq(lessons.id, id)).get()!;
    return { attendance, absenceHours, hoursOverride };
  };
  return { id, row, path: `/terms/${term.id}/courses/${course.id}` };
}
const CLEAN = { attendance: null, absenceHours: null, hoursOverride: null };

function asSomeoneElse() {
  shared.userId = ctx.db.insert(users).values({ name: "Colega" }).returning().get().id;
}

describe("setLessonMarkAction", () => {
  it.each(["attended", "absent", "no_class"] as const)("marks today's lesson as %s and clears it", async (mark) => {
    const { id, row, path } = setup();
    expect(await setLessonMarkAction(id, mark)).toEqual(DONE);
    expect(row()).toEqual({ ...CLEAN, attendance: mark });
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([[path], [`${path}/grades`], [`${path}/attendance`]]);
    expect(await setLessonMarkAction(id, null)).toEqual(DONE);
    expect(row()).toEqual(CLEAN);
  });

  it("partial keeps the hours; another mark erases them", async () => {
    const { id, row } = setup();
    expect(await setLessonMarkAction(id, "partial", 4)).toEqual(DONE);
    expect(row()).toEqual({ ...CLEAN, attendance: "partial", absenceHours: 4 });
    // Hours sent along with another mark are ignored.
    expect(await setLessonMarkAction(id, "attended", 2)).toEqual(DONE);
    expect(row()).toEqual({ ...CLEAN, attendance: "attended" });
  });

  it("partial without hours, or with hours that are not whole, is refused", async () => {
    const { id, row } = setup();
    expect((await setLessonMarkAction(id, "partial")).errors.hours).toBe("Informe quantas horas você faltou.");
    for (const hours of [0, -1, 1.5, NaN, "2" as never])
      expect((await setLessonMarkAction(id, "partial", hours)).errors.hours).toContain("número inteiro");
    expect(row()).toEqual(CLEAN);
  });

  it("partial above the hours of the lesson is refused, by the corrected length when there is one", async () => {
    const { id, row } = setup();
    expect((await setLessonMarkAction(id, "partial", 5)).errors.hours).toBe("Esta aula tem 4 h. Informe de 1 a 4.");
    await setLessonHoursAction(id, 2);
    expect((await setLessonMarkAction(id, "partial", 3)).errors.hours).toContain("tem 2 h");
    expect(row().attendance).toBeNull();
  });

  it("a future lesson takes no mark, but can be cleared", async () => {
    const { id, row } = setup("2026-09-15");
    for (const mark of ["attended", "absent", "no_class"] as const)
      expect((await setLessonMarkAction(id, mark)).errors.form).toContain("ainda não aconteceu");
    expect((await setLessonMarkAction(id, "partial", 1)).errors.form).toContain("ainda não aconteceu");
    expect(row()).toEqual(CLEAN);
    ctx.db.update(lessons).set({ attendance: "absent" }).where(eq(lessons.id, id)).run();
    expect(await setLessonMarkAction(id, null)).toEqual(DONE);
    expect(row()).toEqual(CLEAN);
  });

  it("refuses an unknown mark, another user's lesson and an unknown one", async () => {
    const { id, row } = setup();
    expect((await setLessonMarkAction(id, "late" as never)).errors.mark).toBeTruthy();
    asSomeoneElse();
    expect(await setLessonMarkAction(id, "absent")).toEqual(GONE);
    expect(await setLessonMarkAction(id, null)).toEqual(GONE);
    expect(await setLessonMarkAction("x", "absent")).toEqual(GONE);
    expect(await setLessonMarkAction(crypto.randomUUID(), "absent")).toEqual(GONE);
    expect(row()).toEqual(CLEAN);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("setLessonHoursAction", () => {
  it("corrects the length and goes back to the schedule, keeping the mark", async () => {
    const { id, row } = setup();
    await setLessonMarkAction(id, "absent");
    expect(await setLessonHoursAction(id, 3)).toEqual(DONE);
    expect(row()).toEqual({ attendance: "absent", absenceHours: null, hoursOverride: 3 });
    expect(await setLessonHoursAction(id, null)).toEqual(DONE);
    expect(row().hoursOverride).toBeNull();
  });

  it("refuses what is not a whole number from 1 to 24", async () => {
    const { id, row } = setup();
    for (const hours of [0, -2, 2.5, 25, "3" as never, undefined as never])
      expect((await setLessonHoursAction(id, hours)).errors.hours).toBeTruthy();
    expect(row()).toEqual(CLEAN);
  });

  it("refuses a length below the partial absence, also when going back to the schedule", async () => {
    const { id, row } = setup();
    await setLessonHoursAction(id, 6);
    await setLessonMarkAction(id, "partial", 5);
    expect((await setLessonHoursAction(id, 4)).errors.hours).toBe(
      "Você marcou 5 h de falta nesta aula. Mude a falta antes de deixar a aula com 4 h.",
    );
    expect((await setLessonHoursAction(id, null)).errors.hours).toContain("com 4 h");
    expect(await setLessonHoursAction(id, 5)).toEqual(DONE);
    expect(row()).toEqual({ attendance: "partial", absenceHours: 5, hoursOverride: 5 });
  });

  it("does not touch another user's lesson", async () => {
    const { id, row } = setup();
    asSomeoneElse();
    expect(await setLessonHoursAction(id, 2)).toEqual(GONE);
    expect(row()).toEqual(CLEAN);
  });
});
