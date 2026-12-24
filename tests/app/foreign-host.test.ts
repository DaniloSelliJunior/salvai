import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { proposeGradingRuleAction } from "@/actions/rule-proposal";
import { setGradeAction } from "@/actions/grades";
import { updateTermAction } from "@/actions/terms";
import CourseGradesPage from "@/app/terms/[termId]/courses/[courseId]/grades/page";
import CourseLayout from "@/app/terms/[termId]/courses/[courseId]/layout";
import NewTermPage from "@/app/terms/new/page";
import { createAssessment } from "@/db/calendar";
import { assessments, terms } from "@/db/schema";
import { seed } from "../helpers/seed";
import { createTestDb } from "../helpers/test-db";

// Pages and Server Functions with the real getDb(): only the request (the
// Host header) is simulated. The file routes have their own tests.
const shared = vi.hoisted(() => ({ host: null as string | null }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(shared.host === null ? {} : { host: shared.host }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

let ctx: ReturnType<typeof createTestDb>;
let ids: { termId: string; courseId: string; assessmentId: string };

beforeEach(() => {
  ctx = createTestDb();
  vi.stubEnv("DATA_DIR", ctx.dir);
  const s = seed(ctx.db);
  const term = s.term();
  const course = s.course(term.id);
  createAssessment(ctx.db, course, { name: "P1", kind: "exam", date: null, weight: 1 });
  ids = { termId: term.id, courseId: course.id, assessmentId: ctx.db.select().from(assessments).get()!.id };
});
afterEach(() => {
  delete (globalThis as { salvaiDb?: unknown }).salvaiDb;
  vi.unstubAllEnvs();
  ctx.cleanup();
});

const rename = () => {
  const form = new FormData();
  form.set("name", "Invadido");
  form.set("startDate", "2026-08-05");
  form.set("endDate", "2026-12-11");
  return updateTermAction(ids.termId, { errors: {} }, form);
};
const params = () => Promise.resolve({ termId: ids.termId, courseId: ids.courseId });
const pages: [string, () => Promise<unknown>][] = [
  ["Notas", () => CourseGradesPage({ params: params(), searchParams: Promise.resolve({}) })],
  ["the course layout", () => CourseLayout({ params: params(), children: null })],
  ["Novo semestre", () => NewTermPage()],
];

describe.each(["evil.example", "evil.example:3000", "localhost.evil.example:3000", "192.168.0.10:3000", null])("Host %s", (host) => {
  beforeEach(() => {
    shared.host = host;
  });

  it.each(pages)("does not open %s", async (_, open) => {
    await expect(open()).rejects.toThrow(/Host/);
  });

  it("runs no Server Function and changes nothing", async () => {
    await expect(rename()).rejects.toThrow(/Host/);
    await expect(setGradeAction(ids.assessmentId, "10")).rejects.toThrow(/Host/);
    await expect(proposeGradingRuleAction(ids.courseId)).rejects.toThrow(/Host/);
    expect(ctx.db.select().from(terms).get()!.name).toBe("2026/2");
    expect(ctx.db.select().from(assessments).get()!.grade).toBeNull();
  });
});

describe.each(["localhost:3000", "127.0.0.1:3000", "[::1]:3000", "localhost"])("Host %s", (host) => {
  beforeEach(() => {
    shared.host = host;
  });

  it.each(pages)("opens %s", async (_, open) => {
    await expect(open()).resolves.toBeTruthy();
  });

  it("runs a Server Function", async () => {
    expect(await rename()).toMatchObject({ done: true });
    expect(ctx.db.select().from(terms).get()!.name).toBe("Invadido");
  });
});
