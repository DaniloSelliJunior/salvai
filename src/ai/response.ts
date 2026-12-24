import { z } from "zod";

// Turns the model's text into checked data. Broken JSON and JSON outside the
// schema are both "resposta fora do formato": the queue tries once more and
// then opens the manual entry (docs/especificacao.md, section 11).

export type ParsedResponse<T> =
  | { ok: true; data: T }
  | { ok: false; problem: "invalid_json" | "invalid_shape"; message: string; logText: string };

const LOGGED_FIELDS = 10;

// Which fields failed, for the terminal: only the path (our field names and
// positions in a list) and the code of the error. Never `issue.message`,
// which may quote the answer, and never a value.
function failedFields(issues: z.core.$ZodIssue[]): string {
  const fields = issues.slice(0, LOGGED_FIELDS).map(({ path, code }) => `${path.join(".") || "(raiz)"}: ${code}`);
  const more = issues.length - fields.length;
  return fields.join("; ") + (more > 0 ? `; e mais ${more}` : "");
}

export function parseAiResponse<T>(schema: z.ZodType<T>, text: string): ParsedResponse<T> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    const message = "A resposta da IA não é um JSON válido.";
    return { ok: false, problem: "invalid_json", message, logText: "não é um JSON válido" };
  }
  const result = schema.safeParse(json);
  if (!result.success) {
    const where = result.error.issues
      .slice(0, 3)
      .map((issue) => `${issue.path.join(".") || "(raiz)"}: ${issue.message}`)
      .join("; ");
    return {
      ok: false,
      problem: "invalid_shape",
      message: `A resposta da IA está fora do formato (${where}).`,
      logText: failedFields(result.error.issues),
    };
  }
  return { ok: true, data: result.data };
}

type JsonSchemaNode = Record<string, unknown>;

// Zod writes "X or null" as anyOf: [X, {type: "null"}]. Gemini documents only
// the type array for it: {"type": ["string", "null"]} (structured output page,
// read on 2026-12-20; `nullable` is not mentioned there), so X takes the place
// of the anyOf with "null" among its types. An enum must list null too, or
// JSON Schema would refuse it.
function nullAsTypeArray(node: JsonSchemaNode) {
  const options = node.anyOf;
  if (!Array.isArray(options) || options.length !== 2) return;
  const value = (options as JsonSchemaNode[]).find((option) => option.type !== "null");
  const hasNull = (options as JsonSchemaNode[]).some((option) => option.type === "null");
  if (!hasNull || typeof value?.type !== "string") return;
  delete node.anyOf;
  Object.assign(node, value, { type: [value.type, "null"] });
  if (Array.isArray(value.enum)) node.enum = [...value.enum, null];
}

// Keeps only what gives the answer its shape: type, properties, required,
// items and enum. Gemini turns the schema into a state machine and refuses it
// with a 400 ("too many states for serving") when it has many limits, such as
// maxItems or maximum (confirmed with a real call on 2026-12-20). A list of
// what stays, not of what goes, so a new limit in Zod never reaches Gemini.
function shapeOnly(node: JsonSchemaNode): JsonSchemaNode {
  const shape: JsonSchemaNode = {};
  if (node.type !== undefined) shape.type = node.type;
  if (node.enum !== undefined) shape.enum = node.enum;
  if (node.properties !== undefined) {
    // The keys here are our field names, not schema keywords: all stay.
    const fields = Object.entries(node.properties as Record<string, JsonSchemaNode>);
    shape.properties = Object.fromEntries(fields.map(([name, field]) => [name, shapeOnly(field)]));
  }
  if (node.required !== undefined) shape.required = node.required;
  if (node.items !== undefined) shape.items = shapeOnly(node.items as JsonSchemaNode);
  return shape;
}

// The JSON Schema sent to the provider. "output" so that fields with a
// default (null) still show up as required: the model is asked to always
// write them, while our parse forgives a missing one. It carries no limits:
// the original Zod schema, which this function does not change, checks them
// all on the answer (parseAiResponse).
export function responseJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema, {
    io: "output",
    target: "draft-07",
    override: ({ jsonSchema }) => nullAsTypeArray(jsonSchema as JsonSchemaNode),
  });
  return shapeOnly(json as JsonSchemaNode);
}
