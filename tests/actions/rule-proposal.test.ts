import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { acceptAiPrivacyAction, proposeGradingRuleAction } from "@/actions/rule-proposal";
import { FakeAiProvider, type FakeReply, textReply } from "@/ai/fake-provider";
import { gradingRuleReplies } from "@/ai/fake-replies";
import { gradingRuleInstructions } from "@/ai/grading-rule";
import { AiKeyRejectedError } from "@/ai/provider";
import { UnconfiguredAiProvider } from "@/ai/unconfigured-provider";
import { createAiJob } from "@/db/ai-jobs";
import { createAssessment } from "@/db/calendar";
import type { Db } from "@/db/open";
import { findCourseGrades } from "@/db/grades";
import { aiJobs, assessments, courses, users } from "@/db/schema";
import { initialEditorState } from "@/domain/grading/rule-editor";
import { proposalToEditor } from "@/domain/grading/rule-proposal";
import { buildSyllabusDraft } from "@/domain/syllabus-draft";
import { createRuleProposer, setRuleProposer } from "@/services/propose-grading-rule";
import { seed } from "../helpers/seed";
import { createTestDb } from "../helpers/test-db";

const shared = vi.hoisted(() => ({ db: undefined as Db | undefined, userId: "" }));
vi.mock("@/db", () => ({ getDb: async () => shared.db }));
vi.mock("@/db/users", async (original) => ({
  ...(await original<typeof import("@/db/users")>()),
  getCurrentUser: async () => ({ id: shared.userId }),
}));

let ctx: ReturnType<typeof createTestDb>;
let s: ReturnType<typeof seed>;
let log: string[];
beforeEach(() => {
  ctx = createTestDb();
  s = seed(ctx.db);
  shared.db = ctx.db;
  shared.userId = s.userId;
  log = [];
});
afterEach(() => {
  setRuleProposer(undefined);
  ctx.cleanup();
});

const RULE = "Média = 0,5·P1 + 0,5·P2. Segredo do plano.";

// A course whose plan was read and confirmed, by someone who accepted the notice.
function readCourse({ text = RULE as string | null, accepted = true } = {}) {
  const term = s.term(crypto.randomUUID()); // one course per term, any number of them
  const course = s.course(term.id);
  const material = s.material(term.id);
  const p1 = createAssessment(ctx.db, course, { name: "P1", kind: "exam", date: null, weight: 0.5 });
  if (!p1.ok) throw new Error("expected ok");
  ctx.db.update(assessments).set({ sourceMaterialId: material.id }).where(eq(assessments.id, p1.value.id)).run();
  const draft = buildSyllabusDraft(
    { courseName: null, professor: null, workloadText: null, workloadPage: null, assessments: [], gradingRule: text === null ? null : { text, page: 3 }, absenceLimit: null, rule: null, contradictions: [] },
    { term, courses: [course], materialCourseId: null },
  );
  const job = createAiJob(ctx.db, material.id, "syllabus");
  ctx.db.update(aiJobs).set({ status: "completed", draft }).where(eq(aiJobs.id, job.id)).run();
  if (accepted) ctx.db.update(users).set({ aiPrivacyAcceptedAt: new Date(1) }).run();
  return course.id;
}
function answers(...replies: FakeReply[]) {
  const provider = new FakeAiProvider(replies);
  setRuleProposer(createRuleProposer(provider, (line) => log.push(line)));
  return provider;
}
const failed = (message: string) => ({ status: "failed", message });
const NO_ANSWER = "A IA não respondeu agora. Tente de novo em alguns minutos.";

describe("proposeGradingRuleAction", () => {
  it("sends only the text of the rule and the names and kinds, and gives the checked answer, saving nothing", async () => {
    const id = readCourse();
    ctx.db.update(assessments).set({ grade: 8.7, maxGrade: 9 }).run(); // never sent
    const provider = answers({ ...textReply(gradingRuleReplies.good), attempts: [{ model: "modelo-x", outcome: "answered" }] });
    const before = ctx.db.$client.serialize();
    const answer = await proposeGradingRuleAction(id);
    expect(answer).toMatchObject({ status: "proposed", response: { passingText: "6,0" } });
    expect(ctx.db.$client.serialize().equals(before)).toBe(true);

    const [request] = provider.requests;
    expect(request.file).toBeUndefined();
    expect(request.text).toBe(`<<<TEXTO>>>\n${RULE}\n<<<FIM>>>\n\n<<<AVALIAÇÕES>>>\n[{"nome":"P1","tipo":"prova"}]\n<<<FIM>>>`);
    expect(request.instructions).toBe(gradingRuleInstructions("list"));
    // The log has the model and the result, never the text nor the answer.
    expect(log).toEqual(["Proposta de regra: modelo modelo-x respondeu.", "Proposta de regra: pronta."]);
  });

  // "MP" is the name of a part, not of an assessment: only the list tells
  // which exams it is.
  it("the exams of \"MP\" come linked to the part", async () => {
    const id = readCourse({ text: "Média = 0,6·MP + 0,4·Trabalho. MP é a média aritmética das provas." });
    const course = ctx.db.select().from(courses).where(eq(courses.id, id)).get()!;
    for (const [name, kind] of [["P2", "exam"], ["Projeto", "assignment"]] as const)
      expect(createAssessment(ctx.db, course, { name, kind, date: null, weight: null }).ok).toBe(true);
    const part = (name: string, weightText: string, items: string[]) => ({ name, weightText, aggregationText: name === "MP" ? "simple" : null, items: items.map((item) => ({ name: item, weightText: null })) });
    const provider = answers(textReply(JSON.stringify({ components: [part("MP", "0,6", ["P1", "P2"]), part("Trabalho", "0,4", ["Projeto"])] })));

    const answer = await proposeGradingRuleAction(id);
    if (answer.status !== "proposed") throw new Error("expected a proposal");
    expect(provider.requests[0].text).toContain('{"nome":"P2","tipo":"prova"},{"nome":"Projeto","tipo":"trabalho"}');

    const found = findCourseGrades(ctx.db, s.userId, id)!;
    const own = found.assessments;
    let next = 0;
    const { state, flags } = proposalToEditor({
      response: answer.response,
      assessments: own,
      minimumAttendance: null,
      base: initialEditorState({ rule: null, isDefaultRule: false, assessments: own }),
      newId: () => `n${next++}`,
    });
    expect(state.components.map((c) => [c.name, c.weight, c.items.map((item) => item.name)])).toEqual([
      ["MP", "60", ["P1", "P2"]],
      ["Trabalho", "40", ["Projeto"]],
    ]);
    expect(Object.keys(flags).filter((key) => key.includes("links"))).toEqual([]);
  });

  it.each<[string, FakeReply, string]>([
    ["the daily limit", { type: "daily_limit", retryAfterMs: 4 * 3_600_000 }, "O limite diário da IA acabou. Tente de novo mais tarde (em cerca de 4 h)."],
    ["the limit per minute", { type: "error", kind: "rate_limit" }, NO_ANSWER],
    ["the network", { type: "error", kind: "network" }, NO_ANSWER],
    ["the server", { type: "error", kind: "server" }, NO_ANSWER],
    ["a refused request", { type: "error", kind: "permanent", message: "texto do provedor" }, "O provedor de IA recusou o pedido."],
    ["broken JSON", textReply(gradingRuleReplies.brokenJson), "A IA respondeu fora do formato. Tente de novo ou monte a regra à mão."],
  ])("explains %s, with a single try", async (_, reply, message) => {
    const id = readCourse();
    const provider = answers(reply, textReply(gradingRuleReplies.good));
    expect(await proposeGradingRuleAction(id)).toEqual(failed(message));
    expect(provider.requests).toHaveLength(1);
    expect(log.join()).not.toMatch(/texto do provedor|Segredo|P1/);
  });

  it("proposes nothing for a rule the editor cannot hold, and says why", async () => {
    const unsupportedReason = "A nota final é a menor entre duas notas.";
    answers(textReply(JSON.stringify({ components: [], unsupportedReason })));
    expect(await proposeGradingRuleAction(readCourse())).toEqual(
      failed(`A regra do plano não cabe no formulário do app, então nada foi proposto. A IA disse: ${unsupportedReason}`),
    );
  });

  it("the log says which fields were out of the format, never what they had", async () => {
    answers(textReply(JSON.stringify({ passingText: 6, components: "Segredo" })));
    await proposeGradingRuleAction(readCourse());
    expect(log.at(-1)).toMatch(/^Proposta de regra: resposta fora do formato \(.*passingText: invalid_type.*\)\.$/);
    expect(log.join()).not.toContain("Segredo");
  });

  it("explains a missing provider and a refused key", async () => {
    const id = readCourse();
    setRuleProposer(createRuleProposer(new UnconfiguredAiProvider(), () => {}));
    expect(await proposeGradingRuleAction(id)).toEqual(failed("A leitura por IA ainda não está configurada."));
    setRuleProposer(createRuleProposer({ generate: () => Promise.reject(new AiKeyRejectedError(401)) }, () => {}));
    expect(await proposeGradingRuleAction(id)).toEqual(failed("A chave da IA não foi aceita pelo Google."));
  });

  it("gives up after the time limit", async () => {
    const provider = new FakeAiProvider([{ type: "hang", ignoreAbort: true }]);
    setRuleProposer(createRuleProposer(provider, () => {}, 10));
    expect(await proposeGradingRuleAction(readCourse())).toEqual(failed(NO_ANSWER));
  });

  it("asks to try again while the server is still starting", async () => {
    expect(await proposeGradingRuleAction(readCourse())).toEqual(failed(NO_ANSWER));
  });

  it("refuses a course without the text, or of someone else, without calling the AI", async () => {
    const provider = answers(textReply(gradingRuleReplies.good));
    expect(await proposeGradingRuleAction(readCourse({ text: null }))).toEqual(failed("Esta disciplina não tem o texto da regra do plano."));
    const id = readCourse();
    shared.userId = ctx.db.insert(users).values({ name: "Colega", aiPrivacyAcceptedAt: new Date() }).returning().get().id;
    for (const course of [id, "not-an-id"])
      expect(await proposeGradingRuleAction(course)).toEqual(failed("Não encontrado. Recarregue a página."));
    expect(provider.requests).toHaveLength(0);
  });

  it("asks for the privacy notice before the first use of the AI", async () => {
    const id = readCourse({ accepted: false });
    const provider = answers(textReply(gradingRuleReplies.good));
    expect(await proposeGradingRuleAction(id)).toEqual({ status: "privacy_required" });
    expect(provider.requests).toHaveLength(0);
    await acceptAiPrivacyAction();
    expect(await proposeGradingRuleAction(id)).toMatchObject({ status: "proposed" });
  });
});

it("keeps the date of the first acceptance", async () => {
  const at = () => ctx.db.select().from(users).get()!.aiPrivacyAcceptedAt;
  ctx.db.update(users).set({ aiPrivacyAcceptedAt: new Date(1000) }).run();
  await acceptAiPrivacyAction();
  expect(at()).toEqual(new Date(1000));
});
