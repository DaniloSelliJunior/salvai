import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeAiProvider, textReply } from "@/ai/fake-provider";
import { parseSyllabusResponse, requestSyllabus } from "@/ai/syllabus";
import { createAiJob } from "@/db/ai-jobs";
import { createAssessment, listCourseAssessments } from "@/db/calendar";
import { findCourseGrades } from "@/db/grades";
import type { Db } from "@/db/open";
import { aiJobs, assessments, courses, events } from "@/db/schema";
import type { GradingRule } from "@/domain/grading/rule";
import { type ExistingAssessment, reviewSyllabus, syllabusConfirmation, syllabusReviewItems } from "@/domain/reading-review";
import { planRuleOf, proposePlanRule, reviewRule, ruleAssessments, ruleConfirmation } from "@/domain/reading-rule";
import { buildSyllabusDraft } from "@/domain/syllabus-draft";
import { confirmReading } from "@/services/confirm-reading";
import { seed } from "../helpers/seed";
import { createTestDb } from "../helpers/test-db";

// The whole way of the rule of a plan, with the fake provider: the answer of
// the AI, the review and the confirmation in the database. One call only.

let ctx: ReturnType<typeof createTestDb>;
let db: Db;
beforeEach(() => {
  ctx = createTestDb();
  db = ctx.db;
});
afterEach(() => ctx.cleanup());

function created(course: { id: string; termId: string }, name: string, date: string | null) {
  const result = createAssessment(db, course, { name, kind: "exam", date, weight: null });
  if (!result.ok) throw new Error("not created");
  return result.value;
}

type Part = { name: string; items?: (string | [string, string])[]; [field: string]: unknown };
const part = ({ items = [], ...fields }: Part) => ({
  weightText: null,
  ...fields,
  items: items.map((item) => (typeof item === "string" ? { name: item } : { name: item[0], weightText: item[1] })),
});
const answer = (names: string[], text: string, components: Part[], rule: object = {}, more: object = {}) =>
  JSON.stringify({
    assessments: names.map((name) => ({ name, kind: /^[PS]/.test(name) ? "exam" : "assignment", dateText: null, weightText: null, page: 1 })),
    gradingRule: { text, page: 2 },
    rule: { scaleText: "0 a 10", passingText: "6,0", components: components.map(part), ...rule },
    contradictions: [],
    ...more,
  });

async function read(reply: string) {
  const s = seed(db);
  const term = s.term("2026/2", "2026-08-03", "2026-12-11");
  const calc = s.course(term.id, "Cálculo I");
  const material = s.material(term.id, calc.id);
  const provider = new FakeAiProvider([textReply(reply)]);
  const parsed = parseSyllabusResponse(await requestSyllabus(provider, { file: { bytes: new Uint8Array([1]), mimeType: "application/pdf" } }));
  if (!parsed.ok) throw new Error(parsed.message);
  expect(provider.requests).toHaveLength(1);
  const draft = buildSyllabusDraft(parsed.data, { term, courses: [calc], materialCourseId: calc.id });
  const job = createAiJob(db, material.id, "syllabus");
  db.update(aiJobs).set({ status: "awaiting_review", draft }).where(eq(aiJobs.id, job.id)).run();

  // What the screen does with it.
  const plan = planRuleOf(draft)!;
  const items = syllabusReviewItems(draft).map((item) => ({ ...item, accepted: true }));
  const open = () => {
    const existing: ExistingAssessment[] = listCourseAssessments(db, calc.id);
    const context = { term, courseId: calc.id, existing, savesCourseData: false };
    const list = ruleAssessments(reviewSyllabus(items, context).items, existing);
    const rule = plan.response && reviewRule(proposePlanRule(plan.response, plan.names, list, null), list, null);
    const review = reviewSyllabus(items, { ...context, rule });
    return { rule, review };
  };
  const confirm = (replaces = false, withRule = true) => {
    const { rule, review } = open();
    return confirmReading(db, s.userId, job.id, {
      ...syllabusConfirmation(review, calc.id, ""),
      rule: withRule && rule ? ruleConfirmation(rule.result, review, replaces) : null,
    });
  };
  return {
    s, term, calc, plan, open, confirm,
    saved: () => findCourseGrades(db, s.userId, calc.id)!,
    status: () => db.select().from(aiJobs).where(eq(aiJobs.id, job.id)).get()!.status,
  };
}

const TEXT = "Média final = 0,75*MP + 0,25*MT; MP = média aritmética das duas notas de prova (ou da sub, se for maior); MT = média das notas dos trabalhos";
const mpmt = (more: object = {}) =>
  answer(
    ["P1", "P2", "Sub", "T1", "T2", "T3"],
    TEXT,
    [
      { name: "MP", weightText: "0,75", aggregationText: "simple", items: ["P1", "P2"] },
      { name: "MT", weightText: "0,25", aggregationText: "simple", items: ["T1", "T2", "T3"] },
    ],
    { substitute: { assessmentName: "Sub", appliesTo: "lowest", componentNames: ["MP"] } },
    more,
  );

// Each part of the saved rule with the assessments linked to it, by name.
function partsOf({ rule, assessments: list }: { rule: GradingRule | null; assessments: { name: string; ruleKey: string | null }[] }) {
  const byKey = new Map(list.map((assessment) => [assessment.ruleKey, assessment.name]));
  return rule!.components.map((c) => [c.name, c.weight, (c.items ?? [{ id: c.id }]).map((item) => byKey.get(item.id))]);
}

describe("the rule of a plan, from the answer to the database", () => {
  it("MP and MT: links the exams and the assignments, and saves all of it at once", async () => {
    const { open, confirm, saved, status } = await read(mpmt());
    const { rule, review } = open();
    expect(rule!.ready).toBe(true);
    expect(rule!.parts.map(({ name, text, weight }) => [name, text, weight])).toEqual([
      ["MP", "média simples de P1 e P2", "75%"],
      ["MT", "média simples de T1, T2 e T3", "25%"],
    ]);
    expect(rule!.exams[0].text).toContain("Sub, no lugar da menor nota");
    expect(review.weightsWarning).toBeNull();

    expect(confirm()).toMatchObject({ ok: true, count: 6, ruleSaved: true });
    expect(partsOf(saved())).toEqual([
      ["MP", 0.75, ["P1", "P2"]],
      ["MT", 0.25, ["T1", "T2", "T3"]],
    ]);
    expect(saved().isDefaultRule).toBe(false);
    expect(saved().assessments.find(({ name }) => name === "Sub")!.role).toBe("substitute");
    expect(saved().rule!.substituteExam!.mode).toBe("replaces_lowest");
    expect(status()).toBe("completed");
  });

  it("weights in percent", async () => {
    const { open, confirm, saved } = await read(
      answer(["P1", "P2", "Projeto"], "P1 30%, P2 30 %, projeto 40%", [
        { name: "P1", weightText: "30%", items: ["P1"] },
        { name: "P2", weightText: "30 %", items: ["P2"] },
        { name: "Projeto", weightText: "40%", items: ["Projeto"] },
      ]),
    );
    expect(open().rule!.ready).toBe(true);
    expect(confirm().ok).toBe(true);
    expect(partsOf(saved())).toEqual([["P1", 0.3, ["P1"]], ["P2", 0.3, ["P2"]], ["Projeto", 0.4, ["Projeto"]]]);
  });

  it("a sum of points: the code finds each share and the scale, and says so", async () => {
    const { open } = await read(
      answer(
        ["P1", "Lista"],
        "prova vale 80 pts e lista 20 pts",
        [
          { name: "P1", weightText: "80 pontos", items: ["P1"] },
          { name: "Lista", weightText: "20 pontos", items: ["Lista"] },
        ],
        { scaleText: null, passingText: "60" },
      ),
    );
    const { rule } = open();
    expect(rule!.parts.map(({ weight }) => weight)).toEqual(["80%", "20%"]);
    expect(rule!.general).toBe("Notas de 0 a 100, aprovação com média 60,0.");
    expect(rule!.checks.join(" ")).toContain("P1: ");
  });

  it("a group that drops the lowest", async () => {
    const { open, confirm, saved } = await read(
      answer(["P1", "L1", "L2", "L3"], "prova 60%, listas 40% (cai a pior)", [
        { name: "Prova", weightText: "60%", items: ["P1"] },
        { name: "Listas", weightText: "40%", aggregationText: "simple", dropLowestText: "a menor nota é descartada", items: ["L1", "L2", "L3"] },
      ]),
    );
    expect(open().rule!.parts[1].text).toBe("média simples de L1, L2 e L3, sem a menor nota");
    expect(confirm().ok).toBe(true);
    expect(saved().rule!.components[1].dropLowest).toBe(1);
  });

  it("no weights: nothing is invented, the box comes unmarked and the rule is not valid", async () => {
    const { open, confirm, saved } = await read(
      answer(["P1", "P2"], "a média considera as provas", [{ name: "P1", items: ["P1"] }, { name: "P2", items: ["P2"] }]),
    );
    const { rule } = open();
    expect([rule!.ready, rule!.result.ok]).toEqual([false, false]);
    expect(rule!.parts.map(({ weight }) => weight)).toEqual([null, null]);
    expect(confirm(false, false)).toMatchObject({ ok: true, count: 2, ruleSaved: false });
    expect(saved().isDefaultRule).toBe(true);
  });

  it("weights that do not add up to 100%: a warning, and the box comes unmarked", async () => {
    const { open } = await read(
      answer(["P1", "P2"], "P1 40% P2 40%", [
        { name: "P1", weightText: "40%", items: ["P1"] },
        { name: "P2", weightText: "40%", items: ["P2"] },
      ]),
    );
    const { rule } = open();
    expect([rule!.ready, rule!.result.ok]).toEqual([false, true]);
    expect(rule!.checks[0]).toBe("Os pesos da regra somam 80%, não 100%.");
  });

  it("a formula that does not fit: no rule, the text stays and the reason is said", async () => {
    const text = "Média = raiz quadrada de P1 x P2";
    const { plan, open, confirm, saved } = await read(answer(["P1", "P2"], text, [], { unsupportedReason: "usa média geométrica." }));
    expect(plan.reason).toBe("A regra deste plano não cabe no modelo do app: usa média geométrica.");
    expect(plan.text).toEqual({ text, page: 2 });
    expect(open().rule).toBeNull();
    expect(confirm()).toMatchObject({ ok: true, ruleSaved: false });
    expect(saved().planRule!.text).toBe(text);
  });

  it("keeps what the plan contradicts, for the review", async () => {
    const { plan } = await read(mpmt({ contradictions: ["São 3 trabalhos na lista e 4 no cronograma."] }));
    expect(plan.contradictions).toEqual(["São 3 trabalhos na lista e 4 no cronograma."]);
  });

  it("a rule already saved is only replaced when the student saw it", async () => {
    const { calc, confirm, saved, status } = await read(mpmt());
    const old: GradingRule = { version: 1, scale: 10, passingGrade: 7, components: [{ id: "x", name: "Tudo", weight: 1, aggregation: "average" }], customFormula: null };
    db.update(courses).set({ gradingRule: old }).where(eq(courses.id, calc.id)).run();
    expect(confirm()).toMatchObject({ ok: false, form: expect.stringContaining("já tem uma regra") });
    expect([saved().rule, saved().assessments.length, status()]).toEqual([old, 0, "awaiting_review"]);
    expect(confirm(true)).toMatchObject({ ok: true, ruleSaved: true });
    expect(saved().rule!.components.map(({ name }) => name)).toEqual(["MP", "MT"]);
  });

  it("links an assessment the course already had, and keeps its id and grade", async () => {
    const { calc, confirm, saved } = await read(mpmt());
    const p1 = created(calc, "p1", "2026-10-02");
    db.update(assessments).set({ grade: 8 }).where(eq(assessments.id, p1.id)).run();
    expect(confirm()).toMatchObject({ ok: true, count: 5 });
    const kept = saved().assessments.find(({ id }) => id === p1.id)!;
    expect([kept.name, kept.grade, kept.date, kept.ruleKey !== null]).toEqual(["p1", 8, "2026-10-02", true]);
  });

  it.each([
    ["saving the rule", "CREATE TRIGGER fail BEFORE UPDATE OF grading_rule ON courses BEGIN SELECT RAISE(ABORT, 'boom'); END"],
    ["linking the assessments", "CREATE TRIGGER fail BEFORE UPDATE OF role ON assessments WHEN NEW.role = 'substitute' BEGIN SELECT RAISE(ABORT, 'boom'); END"],
  ])("a failure in the middle, %s, undoes everything", async (_, trigger) => {
    const { confirm, saved, status } = await read(mpmt());
    db.$client.exec(trigger);
    expect(() => confirm()).toThrow("boom");
    expect([db.select().from(assessments).all().length, db.select().from(events).all().length]).toEqual([0, 0]);
    expect([saved().rule, status()]).toEqual([null, "awaiting_review"]);
    db.$client.exec("DROP TRIGGER fail");
    expect(confirm().ok).toBe(true);
  });

  it("refuses a link to a position that was not sent, and to another course", async () => {
    const { s, term, calc, open, status } = await read(mpmt());
    const other = created(s.course(term.id, "Física"), "P1", null);
    const { rule, review } = open();
    const good = ruleConfirmation(rule!.result, review, false)!;
    const [leaf] = Object.keys(good.links.leafLinks);
    const job = db.select().from(aiJobs).get()!;
    for (const ref of ["new:99", other.id]) {
      const bad = { ...good, links: { ...good.links, leafLinks: { ...good.links.leafLinks, [leaf]: ref } } };
      expect(confirmReading(db, s.userId, job.id, { ...syllabusConfirmation(review, calc.id, ""), rule: bad }).ok).toBe(false);
    }
    expect([db.select().from(assessments).all().length, status()]).toEqual([1, "awaiting_review"]);
  });
});
