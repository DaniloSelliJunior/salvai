import { describe, expect, it } from "vitest";
import { parseGradingRuleResponse, requestGradingRule } from "@/ai/grading-rule";
import { DemoAiProvider, demoSyllabusReply, knownCourseNames } from "@/ai/demo-provider";
import { AiError } from "@/ai/provider";
import { parseScheduleResponse, scheduleInstructions, requestSchedule } from "@/ai/schedule";
import { parseSyllabusResponse, requestSyllabus } from "@/ai/syllabus";
import { buildScheduleDraft } from "@/domain/schedule-draft";
import { buildSyllabusDraft } from "@/domain/syllabus-draft";

// A term around "today" (15/03/2027), so the demo dates fall inside it.
const today = new Date(2027, 2, 15, 12);
const term = { startDate: "2027-02-01", endDate: "2027-07-10" };
const CALC = "11111111-1111-4111-8111-111111111111";
const courses = [{ id: CALC, name: 'Cálculo "A"' }];
const pdf = { bytes: new Uint8Array([1]), mimeType: "application/pdf" };
const png = { bytes: new Uint8Array([1]), mimeType: "image/png" };

const codes = (flags: { code: string }[]) => flags.map((flag) => flag.code);

describe("DemoAiProvider", () => {
  it("answers 'Ler plano' with good items and items with [!], in the real format", async () => {
    const text = await requestSyllabus(new DemoAiProvider(() => today, 0), { file: pdf });
    const parsed = parseSyllabusResponse(text);
    if (!parsed.ok) throw new Error(parsed.message);
    const draft = buildSyllabusDraft(parsed.data, { term, courses, materialCourseId: CALC });

    expect(draft.assessments.map((item) => [item.name, item.date, codes(item.flags)])).toEqual([
      ["P1", "2027-03-29", []],
      ["P2", "2027-04-26", []],
      ["Trabalho em grupo", null, ["date_missing", "weight_unrecognized"]],
      ["Prova substitutiva", "2032-03-15", ["date_outside_term", "weight_missing"]],
    ]);
    expect(draft.courseFlags).toEqual([]);
  });

  it("answers 'Ler horário' with a known course, a new one, a conflict and a slot without day", async () => {
    const text = await requestSchedule(new DemoAiProvider(() => today, 0), {
      file: png,
      courseNames: courses.map((course) => course.name),
    });
    const parsed = parseScheduleResponse(text);
    if (!parsed.ok) throw new Error(parsed.message);
    const draft = buildScheduleDraft(parsed.data, { term, courses, existingSlots: [] });

    expect(draft.slots.map((slot) => [slot.courseId, slot.page, codes(slot.flags)])).toEqual([
      [CALC, null, []],
      [CALC, null, ["conflict"]],
      [CALC, null, ["conflict"]],
      [null, null, []],
      [null, null, ["missing_field"]],
    ]);
    expect(draft.newCourses.map((course) => course.name)).toEqual(["Física Experimental"]);
  });

  it("answers 'Propor regra' with the rule of its own plan", async () => {
    const plan = JSON.parse(demoSyllabusReply(new Date())).gradingRule.text as string;
    const parsed = parseGradingRuleResponse(await requestGradingRule(new DemoAiProvider(() => new Date(), 0), { text: plan }));
    if (!parsed.ok) throw new Error(parsed.message);
    expect(parsed.data.components.map((c) => `${c.weightText} × ${c.name}`).join(" + ")).toBe("0,3 × P1 + 0,3 × P2 + 0,4 × Trabalho");
    expect(plan).toContain("0,3 × P1 + 0,3 × P2 + 0,4 × Trabalho");
    expect(plan).toContain(parsed.data.passingText);
    expect(parsed.data.components.flatMap((c) => c.items)).toEqual([]);
  });

  it("links only the assessments it was told about", async () => {
    const answer = await requestGradingRule(new DemoAiProvider(() => new Date(), 0), {
      text: "texto",
      assessments: [
        { name: "P1", kind: "exam" },
        { name: "Trabalho em grupo", kind: "assignment" },
      ],
    });
    const parsed = parseGradingRuleResponse(answer);
    if (!parsed.ok) throw new Error(parsed.message);
    expect(parsed.data.components.map((c) => c.items.map((item) => item.name))).toEqual([["P1"], [], ["Trabalho em grupo"]]);
    expect(parsed.data.substitute?.assessmentName).toBeNull();
  });

  it("reads the course names back from the schedule instructions", () => {
    expect(knownCourseNames(scheduleInstructions(['Cálculo "A"', "Álgebra. Se uma"]))).toEqual([
      'Cálculo "A"',
      "Álgebra. Se uma",
    ]);
    expect(knownCourseNames(scheduleInstructions([]))).toEqual([]);
  });

  it("stops when the call is cancelled", async () => {
    const controller = new AbortController();
    const reply = new DemoAiProvider().generate({
      instructions: "",
      file: pdf,
      responseSchema: {},
      signal: controller.signal,
    });
    controller.abort();
    await expect(reply).rejects.toBeInstanceOf(AiError);
  });
});
