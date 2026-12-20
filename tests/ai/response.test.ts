import { describe, expect, it } from "vitest";
import { parseAiResponse, responseJsonSchema } from "@/ai/response";
import { scheduleResponseSchema } from "@/ai/schedule";
import { syllabusResponseSchema } from "@/ai/syllabus";

type Node = Record<string, unknown>;

// Every object inside the schema, the root included.
function nodes(value: unknown): Node[] {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (typeof value !== "object" || value === null) return [];
  return [value as Node, ...Object.values(value).flatMap(nodes)];
}

const flows = [
  ["schedule", scheduleResponseSchema],
  ["syllabus", syllabusResponseSchema],
] as const;

describe("JSON Schema sent to the AI", () => {
  it.each(flows)("%s: no anyOf with null, and every field still required", (_, schema) => {
    const all = nodes(responseJsonSchema(schema));
    expect(all.filter((node) => "anyOf" in node)).toEqual([]);
    const objects = all.filter((node) => typeof node.properties === "object" && "required" in node);
    expect(objects.length).toBeGreaterThan(1);
    for (const object of objects)
      expect([...(object.required as string[])].sort()).toEqual(Object.keys(object.properties as Node).sort());
  });

  it("writes an optional value as a type array, also for an enum and an object", () => {
    const schedule = responseJsonSchema(scheduleResponseSchema) as { properties: { slots: { items: { properties: Node } } } };
    const slot = schedule.properties.slots.items.properties;
    expect(slot.courseName).toMatchObject({ type: "string" });
    expect(slot.startTime).toMatchObject({ type: ["string", "null"], maxLength: 20 });
    expect(slot.weekday).toMatchObject({ type: ["integer", "null"], minimum: 1, maximum: 7 });

    const syllabus = responseJsonSchema(syllabusResponseSchema) as { properties: Node };
    const assessment = (syllabus.properties.assessments as { items: { properties: Node } }).items.properties;
    expect(assessment.kind).toMatchObject({ type: ["string", "null"], enum: ["exam", "assignment", null] });
    expect(syllabus.properties.gradingRule).toMatchObject({
      type: ["object", "null"],
      properties: { text: { type: "string" }, page: { type: ["integer", "null"] } },
      required: ["text", "page"],
    });
  });

  it("does not change the check of the answer: null is still valid, a wrong kind is not", () => {
    const slot = { courseName: "Cálculo I", weekday: null, startTime: null, endTime: null, location: null, professor: null, page: null };
    expect(parseAiResponse(scheduleResponseSchema, JSON.stringify({ slots: [slot] }))).toEqual({ ok: true, data: { slots: [slot] } });

    const assessment = { name: "P1", kind: null, dateText: null, weightText: null, page: null };
    const answer = { courseName: null, professor: null, assessments: [assessment], gradingRule: null, absenceLimit: null };
    expect(parseAiResponse(syllabusResponseSchema, JSON.stringify(answer))).toEqual({ ok: true, data: answer });
    const wrong = { ...answer, assessments: [{ ...assessment, kind: "quiz" }] };
    expect(parseAiResponse(syllabusResponseSchema, JSON.stringify(wrong)).ok).toBe(false);
  });
});
