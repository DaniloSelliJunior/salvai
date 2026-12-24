import { eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  saveAttendanceSettingsAction,
  saveGradingRuleWithLinksAction,
  setGradeAction,
  setMissedAction,
} from "@/actions/grades";
import { createAiJob } from "@/db/ai-jobs";
import { createAssessment, createScheduleSlot } from "@/db/calendar";
import { findCourseGrades } from "@/db/grades";
import type { Db } from "@/db/open";
import { aiJobs, assessments, courses, lessons, terms, users } from "@/db/schema";
import { gradingRuleSchema } from "@/domain/grading/rule";
import { buildSyllabusDraft } from "@/domain/syllabus-draft";
import { seed } from "../helpers/seed";
import { createTestDb } from "../helpers/test-db";

const shared = vi.hoisted(() => ({ db: undefined as Db | undefined, userId: "" }));
vi.mock("@/db", () => ({ getDb: async () => shared.db }));
vi.mock("@/db/users", async (original) => ({
  ...(await original<typeof import("@/db/users")>()),
  getCurrentUser: async () => ({ id: shared.userId }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

let ctx: ReturnType<typeof createTestDb>;
let s: ReturnType<typeof seed>;
beforeEach(() => {
  ctx = createTestDb();
  s = seed(ctx.db);
  shared.db = ctx.db;
  shared.userId = s.userId;
});
afterEach(() => ctx.cleanup());

const DONE = { errors: {}, done: true };
const GONE = { errors: { form: "Não encontrado. Recarregue a página." } };

function setup() {
  const term = s.term();
  const course = s.course(term.id);
  const add = (name: string, weight: number | null, kind: "exam" | "assignment" = "exam", date: string | null = null) => {
    const result = createAssessment(ctx.db, course, { name, kind, date, weight });
    if (!result.ok) throw new Error("expected ok");
    return result.value;
  };
  const row = (id: string) => ctx.db.select().from(assessments).where(eq(assessments.id, id)).get()!;
  const load = () => findCourseGrades(ctx.db, shared.userId, course.id)!;
  return { term, course, add, row, load };
}

// Another account, with nothing of this one.
function asSomeoneElse() {
  shared.userId = ctx.db.insert(users).values({ name: "Colega" }).returning().get().id;
}

const rule = { version: 1, passingGrade: 5, scale: 20, components: [{ id: "P1", name: "P1", weight: 1 }] };

const NO_LINKS = { leafLinks: {}, substituteAssessmentId: null as string | null, complementaryAssessmentId: null as string | null };
const saveRule = (courseId: string, value: unknown, links: object = {}) =>
  saveGradingRuleWithLinksAction(courseId, { rule: value, links: { ...NO_LINKS, ...links } });

describe("setGradeAction", () => {
  it("saves with a comma or a dot and clears with an empty field", async () => {
    const { add, row } = setup();
    const { id } = add("P1", 0.4);
    expect(await setGradeAction(id, "7,5")).toEqual(DONE);
    expect(row(id).grade).toBe(7.5);
    expect(await setGradeAction(id, "10")).toEqual(DONE);
    expect(await setGradeAction(id, "")).toEqual(DONE);
    expect(row(id).grade).toBeNull();
  });

  it("refuses what is not a grade and what is out of range, changing nothing", async () => {
    const { add, row } = setup();
    const { id } = add("P1", 0.4);
    await setGradeAction(id, "6");
    for (const text of ["abc", "-1", "10,5"])
      expect(await setGradeAction(id, text)).toEqual({ errors: { grade: "Use um número de 0 a 10." } });
    expect(row(id).grade).toBe(6);
  });

  it("the maximum is the assessment's own, or the scale of the saved rule", async () => {
    const { course, add } = setup();
    const own = add("P1", 0.4);
    const other = add("P2", 0.6);
    ctx.db.update(assessments).set({ maxGrade: 5 }).where(eq(assessments.id, own.id)).run();
    await saveRule(course.id, rule);
    expect((await setGradeAction(own.id, "6")).errors.grade).toBe("Use um número de 0 a 5.");
    expect(await setGradeAction(other.id, "18")).toEqual(DONE);
  });

  it("does not touch another user's assessment, nor an unknown one", async () => {
    const { add, row } = setup();
    const { id } = add("P1", 0.4);
    asSomeoneElse();
    expect(await setGradeAction(id, "7")).toEqual(GONE);
    expect(await setGradeAction("x", "7")).toEqual(GONE);
    expect(row(id).grade).toBeNull();
  });
});

describe("setMissedAction", () => {
  it("marks and unmarks an exam, keeping the grade it had", async () => {
    const { add, row } = setup();
    const { id } = add("P1", 0.4);
    await setGradeAction(id, "7");
    expect(await setMissedAction(id, true)).toEqual(DONE);
    expect(row(id)).toMatchObject({ missed: true, grade: 7 });
    expect(await setMissedAction(id, false)).toEqual(DONE);
    expect(row(id)).toMatchObject({ missed: false, grade: 7 });
  });

  it("refuses an assignment, a value that is not a boolean and another user", async () => {
    const { add, row } = setup();
    const work = add("T1", 0.4, "assignment");
    expect((await setMissedAction(work.id, true)).errors.form).toContain("Só uma prova");
    const exam = add("P1", 0.6);
    expect(await setMissedAction(exam.id, "true" as never)).toEqual(GONE);
    asSomeoneElse();
    expect(await setMissedAction(exam.id, true)).toEqual(GONE);
    expect(row(exam.id).missed).toBe(false);
  });
});

describe("settings of the course", () => {
  const form = (workloadHours: string, minimumAttendance: string) => {
    const data = new FormData();
    data.set("workloadHours", workloadHours);
    data.set("minimumAttendance", minimumAttendance);
    return data;
  };
  const saved = (id: string) => ctx.db.select().from(courses).where(eq(courses.id, id)).get()!;

  it("saves the workload and the minimum attendance, and clears them", async () => {
    const { course } = setup();
    expect(await saveAttendanceSettingsAction(course.id, { errors: {} }, form("60", "75"))).toEqual(DONE);
    expect(saved(course.id)).toMatchObject({ workloadHours: 60, minimumAttendance: 0.75 });
    await saveAttendanceSettingsAction(course.id, { errors: {} }, form("", ""));
    expect(saved(course.id)).toMatchObject({ workloadHours: null, minimumAttendance: null });
  });

  it("refuses invalid values with the message on the field", async () => {
    const { course } = setup();
    const { errors } = await saveAttendanceSettingsAction(course.id, { errors: {} }, form("60,5", "120"));
    expect(Object.keys(errors)).toEqual(["workloadHours", "minimumAttendance"]);
    expect((await saveAttendanceSettingsAction(course.id, { errors: {} }, form("0", ""))).errors).toHaveProperty("workloadHours");
    expect(saved(course.id).workloadHours).toBeNull();
  });

  it("saves a valid rule and refuses an invalid one", async () => {
    const { course, load } = setup();
    expect(await saveRule(course.id, rule)).toEqual(DONE);
    expect(load()).toMatchObject({ isDefaultRule: false, rule: { scale: 20, passingGrade: 5 } });
    expect((await saveRule(course.id, { ...rule, components: [] })).errors.form).toContain("não é válida");
    expect((await saveGradingRuleWithLinksAction(course.id, { rule, links: { leafLinks: { P1: "x" } } })).errors.form).toContain("não é válida");
    expect(load().rule).toEqual(gradingRuleSchema.parse(rule));
  });

  it("refuses another user's course", async () => {
    const { course } = setup();
    asSomeoneElse();
    expect(await saveRule(course.id, rule)).toEqual(GONE);
    expect(await saveAttendanceSettingsAction(course.id, { errors: {} }, form("60", "75"))).toEqual(GONE);
    expect(saved(course.id)).toMatchObject({ gradingRule: null, workloadHours: null });
  });
});

describe("saveGradingRuleWithLinksAction", () => {
  const two = {
    version: 1,
    passingGrade: 6,
    components: [
      { id: "A", name: "Provas", weight: 0.6 },
      { id: "B", name: "Listas", weight: 0.4, dropLowest: 1, items: [{ id: "b1", name: "L1" }, { id: "b2", name: "L2" }] },
    ],
  };
  const extra = {
    ...two,
    substituteExam: { mode: "replaces_missed_or_lowest", componentIds: ["A"] },
    complementary: { ifAverageBetween: [3, 5.9], minimumAttendance: 0.75, onPass: { setAverageTo: 6 }, onFail: "keep" },
  };

  function full() {
    const base = setup();
    const [p1, p2, p3, p4] = ["P1", "P2", "P3", "P4"].map((name) => base.add(name, 0.2).id);
    const [l1, l2] = ["L1", "L2"].map((name) => base.add(name, null, "assignment").id);
    const links = (...ids: string[]) => ids.map((id) => [base.row(id).role, base.row(id).ruleKey]);
    const attendance = (minimumAttendance: number | null) =>
      ctx.db.update(courses).set({ minimumAttendance }).where(eq(courses.id, base.course.id)).run();
    return { ...base, id: base.course.id, p1, p2, p3, p4, l1, l2, links, attendance, leaves: { A: p1, b1: l1, b2: l2 } };
  }

  it("saves the rule and each link, and reads them back", async () => {
    const c = full();
    c.attendance(0.75);
    expect(await saveRule(c.id, extra, { leafLinks: c.leaves, substituteAssessmentId: c.p2, complementaryAssessmentId: c.p3 })).toEqual(DONE);
    expect(c.links(c.p1, c.l1, c.l2, c.p2, c.p3, c.p4)).toEqual([
      ["regular", "A"], ["regular", "b1"], ["regular", "b2"], ["substitute", null], ["complementary", null], ["regular", null],
    ]);
    expect(c.load()).toMatchObject({ isDefaultRule: false, rule: { substituteExam: { onlyIfHigher: true }, complementary: { minimumAttendance: 0.75 } } });
  });

  it("an item shows the current name of its assessment", async () => {
    const c = full();
    await saveRule(c.id, two, { leafLinks: c.leaves });
    ctx.db.update(assessments).set({ name: "Lista 1" }).where(eq(assessments.id, c.l1)).run();
    expect(c.load().rule?.components[1].items?.map((item) => item.name)).toEqual(["Lista 1", "L2"]);
  });

  it("swaps two assessments, changes the substitute and unlinks everything", async () => {
    const c = full();
    await saveRule(c.id, { ...two, substituteExam: extra.substituteExam }, { leafLinks: c.leaves, substituteAssessmentId: c.p2 });
    const swapped = { A: c.p1, b1: c.l2, b2: c.l1 };
    expect(await saveRule(c.id, { ...two, substituteExam: extra.substituteExam }, { leafLinks: swapped, substituteAssessmentId: c.p3 })).toEqual(DONE);
    expect(c.links(c.l1, c.l2, c.p2, c.p3)).toEqual([["regular", "b2"], ["regular", "b1"], ["regular", null], ["substitute", null]]);
    expect(await saveRule(c.id, two)).toEqual(DONE);
    expect(c.links(c.p1, c.p2, c.p3, c.p4, c.l1, c.l2)).toEqual(Array(6).fill(["regular", null]));
  });

  it("never touches the grade, the maximum, the weight nor the missed exam", async () => {
    const c = full();
    await setGradeAction(c.p2, "7,5");
    await setMissedAction(c.p1, true);
    ctx.db.update(assessments).set({ maxGrade: 8 }).where(eq(assessments.id, c.p2)).run();
    await saveRule(c.id, { ...two, substituteExam: extra.substituteExam }, { leafLinks: c.leaves, substituteAssessmentId: c.p2 });
    expect(c.row(c.p2)).toMatchObject({ role: "substitute", grade: 7.5, maxGrade: 8, weight: 0.2 });
    expect(c.row(c.p1)).toMatchObject({ role: "regular", ruleKey: "A", missed: true });
  });

  it("refuses links that do not fit, and changes nothing", async () => {
    const c = full();
    const other = createAssessment(ctx.db, s.course(c.term.id, "Física"), { name: "P1", kind: "exam", date: null, weight: 1 });
    if (!other.ok) throw new Error("expected ok");
    await saveRule(c.id, two, { leafLinks: c.leaves });
    const before = [c.load().rule, ctx.db.select().from(assessments).all()];
    const sub = { ...two, substituteExam: extra.substituteExam };
    for (const [value, links, field] of [
      [two, { leafLinks: { A: other.value.id } }, "component:A:links"],
      [two, { leafLinks: { A: crypto.randomUUID() } }, "component:A:links"],
      [two, { leafLinks: { ghost: c.p1 } }, "form"],
      [two, { leafLinks: { B: c.p1 } }, "form"],
      [two, { leafLinks: { A: c.l1, b1: c.l1 } }, "component:B:links"],
      [two, { substituteAssessmentId: c.p2 }, "form"],
      [sub, { leafLinks: c.leaves, substituteAssessmentId: c.p1 }, "substitute.assessment"],
      [sub, { substituteAssessmentId: c.l1 }, "substitute.assessment"],
    ] as const)
      expect(Object.keys((await saveRule(c.id, value, links)).errors)).toEqual([field]);
    expect([c.load().rule, ctx.db.select().from(assessments).all()]).toEqual(before);
  });

  it("refuses an attendance that is not the one of the course", async () => {
    const c = full();
    for (const minimum of [null, 0.7]) {
      c.attendance(minimum);
      expect((await saveRule(c.id, extra)).errors).toHaveProperty(["complementary.attendance"]);
    }
    expect(c.load().isDefaultRule).toBe(true);
  });

  it("undoes everything when a step fails", async () => {
    const c = full();
    await saveRule(c.id, two, { leafLinks: c.leaves });
    ctx.db.run(sql.raw(`CREATE TRIGGER fail_role BEFORE UPDATE OF role ON assessments WHEN NEW.role = 'substitute' BEGIN SELECT RAISE(ABORT, 'boom'); END`));
    await expect(
      saveRule(c.id, { ...two, passingGrade: 5, substituteExam: extra.substituteExam }, { leafLinks: { A: c.p4 }, substituteAssessmentId: c.p2 }),
    ).rejects.toThrow();
    expect(c.load().rule?.passingGrade).toBe(6);
    expect(c.links(c.p1, c.p4, c.l1)).toEqual([["regular", "A"], ["regular", null], ["regular", "b1"]]);
  });

  it("refuses another user's course", async () => {
    const c = full();
    asSomeoneElse();
    expect(await saveRule(c.id, two, { leafLinks: c.leaves })).toEqual(GONE);
    expect(c.links(c.p1)).toEqual([["regular", null]]);
  });
});

describe("findCourseGrades", () => {
  it("without a saved rule, builds the default one without saving it", () => {
    const { course, add, load } = setup();
    const p1 = add("P1", 0.4, "exam", "2026-10-02");
    add("Lista", null, "assignment");
    const found = load();
    expect(found).toMatchObject({ isDefaultRule: true, savedRuleInvalid: false, planRule: null });
    expect(found.rule?.components).toMatchObject([{ id: p1.id, name: "P1", weight: 0.4 }]);
    expect(found.assessments.map((a) => [a.name, a.date, a.role, a.missed])).toEqual([
      ["P1", "2026-10-02", "regular", false],
      ["Lista", null, "regular", false],
    ]);
    expect(ctx.db.select().from(courses).where(eq(courses.id, course.id)).get()!.gradingRule).toBeNull();
  });

  it("says when the saved rule cannot be read, instead of hiding it", () => {
    const { course, add, load } = setup();
    add("P1", 1);
    ctx.db.update(courses).set({ gradingRule: { version: 9 } }).where(eq(courses.id, course.id)).run();
    expect(load()).toMatchObject({ isDefaultRule: true, savedRuleInvalid: true });
  });

  it("brings the lessons with hours, corrected hours and marks", () => {
    const { course, load } = setup();
    createScheduleSlot(ctx.db, course, { weekday: 1, startTime: "08:00", endTime: "11:30", location: null, validFrom: null, validUntil: "2026-08-24" });
    const mark = (date: string, values: object) => ctx.db.update(lessons).set(values).where(eq(lessons.date, date)).run();
    mark("2026-08-10", { attendance: "partial", absenceHours: 2 });
    mark("2026-08-17", { attendance: "absent", hoursOverride: 3 });
    const slot = { id: expect.any(String), startTime: "08:00", endTime: "11:30" };
    expect(load().lessons).toEqual([
      { ...slot, date: "2026-08-10", hours: 4, hoursOverride: null, mark: "partial", absenceHours: 2 },
      { ...slot, date: "2026-08-17", hours: 4, hoursOverride: 3, mark: "absent" },
      { ...slot, date: "2026-08-24", hours: 4, hoursOverride: null, mark: null },
    ]);
  });

  it("brings the rule copied from the plan, only from a confirmed reading of this course", () => {
    const { term, course, add, load } = setup();
    const material = s.material(term.id);
    const { id } = add("P1", 1);
    ctx.db.update(assessments).set({ sourceMaterialId: material.id }).where(eq(assessments.id, id)).run();
    const draft = buildSyllabusDraft(
      { courseName: null, professor: null, workloadText: null, workloadPage: null, assessments: [], gradingRule: { text: "MF = P1", page: 3 }, absenceLimit: null, rule: null, contradictions: [] },
      { term, courses: [course], materialCourseId: null },
    );
    const job = createAiJob(ctx.db, material.id, "syllabus");
    const set = (status: "awaiting_review" | "completed") => ctx.db.update(aiJobs).set({ status, draft }).where(eq(aiJobs.id, job.id)).run();
    set("awaiting_review");
    expect(load().planRule).toBeNull();
    set("completed");
    expect(load().planRule).toEqual({ text: "MF = P1", page: 3, materialId: material.id });
  });

  it("finds nothing of another user", () => {
    const { course } = setup();
    asSomeoneElse();
    expect(findCourseGrades(ctx.db, shared.userId, course.id)).toBeUndefined();
    expect(ctx.db.select().from(terms).all()).toHaveLength(1);
  });
});
