import { describe, expect, it } from "vitest";
import { parseAiResponse, responseJsonSchema } from "@/ai/response";
import { scheduleResponseSchema } from "@/ai/schedule";
import { syllabusResponseSchema } from "@/ai/syllabus";

type Node = Record<string, unknown>;

// Every schema node, the root included. The keys of "properties" are field
// names, so only their values are nodes.
function nodes(node: Node): Node[] {
  const children = [...Object.values((node.properties ?? {}) as Record<string, Node>), ...(node.items ? [node.items as Node] : [])];
  return [node, ...children.flatMap(nodes)];
}

// Every key anywhere in the object, whatever it means.
function keys(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keys);
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, inner]) => [key, ...keys(inner)]);
}

const LIMITS = [
  ...["maxItems", "minItems", "uniqueItems", "maxLength", "minLength", "pattern", "format"],
  ...["maximum", "minimum", "exclusiveMaximum", "exclusiveMinimum", "multipleOf"],
  ...["default", "description", "title", "additionalProperties", "anyOf", "nullable", "$schema"],
];

const flows = [
  ["schedule", scheduleResponseSchema],
  ["syllabus", syllabusResponseSchema],
] as const;

describe("JSON Schema sent to the AI", () => {
  it.each(flows)("%s: every field has a type and is still required", (_, schema) => {
    const all = nodes(responseJsonSchema(schema));
    const objects = all.filter((node) => typeof node.properties === "object" && "required" in node);
    expect(objects.length).toBeGreaterThan(1);
    expect(all.filter((node) => node.type === undefined)).toEqual([]);
    for (const object of objects)
      expect([...(object.required as string[])].sort()).toEqual(Object.keys(object.properties as Node).sort());
  });

  it.each(flows)("%s: no limit or decoration at any depth, only the shape", (_, schema) => {
    const sent = responseJsonSchema(schema);
    expect(keys(sent).filter((key) => LIMITS.includes(key))).toEqual([]);
    const allowed = ["type", "properties", "required", "items", "enum"];
    for (const node of nodes(sent)) expect(Object.keys(node).filter((key) => !allowed.includes(key))).toEqual([]);
  });

  it("writes an optional value as a type array, also for an enum and an object", () => {
    const schedule = responseJsonSchema(scheduleResponseSchema) as { properties: { slots: { items: { properties: Node } } } };
    const slot = schedule.properties.slots.items.properties;
    expect(slot.courseName).toEqual({ type: "string" });
    expect(slot.startTime).toEqual({ type: ["string", "null"] });
    expect(slot.weekday).toEqual({ type: ["integer", "null"] });

    const syllabus = responseJsonSchema(syllabusResponseSchema) as { properties: Node };
    const assessment = (syllabus.properties.assessments as { items: { properties: Node } }).items.properties;
    expect(assessment.kind).toEqual({ type: ["string", "null"], enum: ["exam", "assignment", null] });
    expect(syllabus.properties.gradingRule).toEqual({
      type: ["object", "null"],
      properties: { text: { type: "string" }, page: { type: ["integer", "null"] } },
      required: ["text", "page"],
    });
  });

  it("does not change the check of the answer: null is still valid, a wrong kind is not", () => {
    const slot = { courseName: "Cálculo I", weekday: null, startTime: null, endTime: null, location: null, professor: null, page: null };
    expect(parseAiResponse(scheduleResponseSchema, JSON.stringify({ slots: [slot] }))).toEqual({ ok: true, data: { slots: [slot] } });

    const assessment = { name: "P1", kind: null, dateText: null, weightText: null, page: null };
    const answer = { courseName: null, professor: null, workloadText: null, workloadPage: null, assessments: [assessment], gradingRule: null, rule: null, contradictions: [], absenceLimit: null };
    expect(parseAiResponse(syllabusResponseSchema, JSON.stringify(answer))).toEqual({ ok: true, data: answer });
    const wrong = { ...answer, assessments: [{ ...assessment, kind: "quiz" }] };
    expect(parseAiResponse(syllabusResponseSchema, JSON.stringify(wrong)).ok).toBe(false);
  });

  it("still refuses, after the answer, what goes over the limits no longer sent", () => {
    const slot = { courseName: "Cálculo I", weekday: 1, startTime: "08:00", endTime: "10:00", location: null, professor: null, page: 1 };
    const schedule = (slots: unknown[]) => parseAiResponse(scheduleResponseSchema, JSON.stringify({ slots }));
    expect(schedule(Array(80).fill(slot)).ok).toBe(true);
    expect(schedule(Array(81).fill(slot))).toMatchObject({ ok: false, problem: "invalid_shape" });
    expect(schedule([{ ...slot, weekday: 8 }]).ok).toBe(false);
    expect(schedule([{ ...slot, courseName: "x".repeat(121) }]).ok).toBe(false);
    expect(schedule([{ ...slot, page: 0 }]).ok).toBe(false);

    const assessment = { name: "P1", kind: "exam", dateText: null, weightText: null, page: 1 };
    const syllabus = (assessments: unknown[], text = "Média simples") =>
      parseAiResponse(
        syllabusResponseSchema,
        JSON.stringify({ courseName: null, professor: null, assessments, gradingRule: { text, page: 1 }, absenceLimit: null }),
      );
    expect(syllabus(Array(40).fill(assessment)).ok).toBe(true);
    expect(syllabus(Array(41).fill(assessment))).toMatchObject({ ok: false, problem: "invalid_shape" });
    expect(syllabus([assessment], "x".repeat(6001)).ok).toBe(false);
  });
});

describe("what the terminal says about an answer out of the format", () => {
  const logText = (text: string) => {
    const parsed = parseAiResponse(scheduleResponseSchema, text);
    return parsed.ok ? null : parsed.logText;
  };
  const SECRET = "Fulano da Silva";

  it("only the path and the code of each error", () => {
    expect(logText(SECRET)).toBe("não é um JSON válido");
    expect(logText(JSON.stringify(SECRET))).toBe("(raiz): invalid_type");
    expect(logText(JSON.stringify({ [SECRET]: 1 }))).toBe("slots: invalid_type");
    const slot = { courseName: "", weekday: 8, startTime: { [SECRET]: SECRET } };
    expect(logText(JSON.stringify({ slots: [slot] }))).toBe(
      "slots.0.courseName: too_small; slots.0.weekday: too_big; slots.0.startTime: invalid_type",
    );
  });

  it("at most 10 fields", () => {
    const text = logText(JSON.stringify({ slots: Array(14).fill({ courseName: null }) }))!;
    expect(text.split("; ")).toHaveLength(11);
    expect(text).toMatch(/slots\.9\.courseName: invalid_type; e mais 4$/);
  });
});
