import { z } from "zod";

// Turns the model's text into checked data. Broken JSON and JSON outside the
// schema are both "resposta fora do formato": the queue tries once more and
// then opens the manual entry (AGENTS.md, section 11).

export type ParsedResponse<T> =
  | { ok: true; data: T }
  | { ok: false; problem: "invalid_json" | "invalid_shape"; message: string };

export function parseAiResponse<T>(schema: z.ZodType<T>, text: string): ParsedResponse<T> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, problem: "invalid_json", message: "A resposta da IA não é um JSON válido." };
  }
  const result = schema.safeParse(json);
  if (!result.success) {
    const where = result.error.issues
      .slice(0, 3)
      .map((issue) => `${issue.path.join(".") || "(raiz)"}: ${issue.message}`)
      .join("; ");
    return { ok: false, problem: "invalid_shape", message: `A resposta da IA está fora do formato (${where}).` };
  }
  return { ok: true, data: result.data };
}

// The JSON Schema sent to the provider. "output" so that fields with a
// default (null) still show up as required: the model is asked to always
// write them, while our parse forgives a missing one. Restrictions such as
// maxLength may be ignored by the API, which is why Zod checks again.
export function responseJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema, { io: "output", target: "draft-07" }) as Record<string, unknown>;
  delete json.$schema;
  return json;
}
