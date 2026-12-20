import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { replaceSlotAction } from "@/actions/calendar";
import { createScheduleSlot, listCourseSlots } from "@/db/calendar";
import type { Db } from "@/db/open";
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

function setup() {
  const s = seed(ctx.db);
  const term = s.term(); // 2026-08-05 to 2026-12-11
  const course = s.course(term.id);
  const base = { weekday: 1, startTime: "08:00", endTime: "10:00", location: null, validFrom: null, validUntil: null };
  const created = createScheduleSlot(ctx.db, course, base);
  if (!created.ok) throw new Error("expected ok");
  const send = (values: Record<string, string>, slotId = created.value.id) => {
    const form = new FormData();
    const fields = { validFrom: "2026-10-05", weekday: "3", startTime: "14:00", endTime: "16:00", location: "Lab 3", ...values };
    for (const [name, value] of Object.entries(fields)) form.set(name, value);
    return replaceSlotAction(course.id, slotId, { errors: {} }, form);
  };
  return { course, base, send, slots: () => listCourseSlots(ctx.db, course.id) };
}

describe("replaceSlotAction", () => {
  it("changes the class from the date on", async () => {
    const { send, slots } = setup();
    expect(await send({})).toEqual({ errors: {}, done: true });
    expect(slots()).toMatchObject([
      { weekday: 1, validUntil: "2026-10-04", lessonCount: 8 },
      { weekday: 3, validFrom: "2026-10-05", validUntil: null, startTime: "14:00", location: "Lab 3", lessonCount: 10 },
    ]);
  });

  it("checks everything again, with the message on the field, and saves nothing", async () => {
    const { send, slots } = setup();
    const errors = async (values: Record<string, string>) => (await send(values)).errors;
    expect(await errors({ validFrom: "" })).toHaveProperty("validFrom");
    expect(await errors({ validFrom: "2026-02-30" })).toHaveProperty("validFrom");
    expect((await errors({ validFrom: "2027-10-05" })).validFrom).toContain("dentro do semestre");
    expect((await errors({ validFrom: "2026-08-05" })).validFrom).toContain("Use Editar");
    expect(await errors({ endTime: "14:00" })).toHaveProperty("endTime");
    expect(await errors({ startTime: "25:00" })).toHaveProperty("startTime");
    expect(await errors({ weekday: "8" })).toHaveProperty("weekday");
    expect((await errors({ weekday: "1", startTime: "08:00", endTime: "10:00", location: " " })).form).toContain("Nada mudou");
    expect(slots()).toMatchObject([{ validUntil: null, lessonCount: 18 }]);
    expect(slots()).toHaveLength(1);
  });

  it("names the slot it conflicts with, using what the database has now", async () => {
    const { course, base, send, slots } = setup();
    createScheduleSlot(ctx.db, course, { ...base, weekday: 3, startTime: "15:00", endTime: "17:00" });
    expect((await send({})).errors.form).toContain("quarta, 15:00–17:00");
    expect(slots()).toHaveLength(2);
  });

  it("does not find a slot that is not in the course", async () => {
    const { send } = setup();
    expect((await send({}, crypto.randomUUID())).errors.form).toContain("Não encontrado");
    expect((await send({}, "x")).errors.form).toContain("Não encontrado");
  });
});
