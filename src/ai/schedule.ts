import { z } from "zod";
import { COMMON_RULES } from "./instructions";
import { type AiFile, type AiProvider, type AiRequest, callAi } from "./provider";
import { type ParsedResponse, parseAiResponse, responseJsonSchema } from "./response";

// "Ler horário": what the model returns for a timetable (print or PDF).
// The model only transcribes. Linking courses by name_key, checking times
// and conflicts and marking [!] is done by the code (src/domain/schedule-draft.ts).

const optionalText = (max: number) => z.string().trim().max(max).nullable().default(null);
const page = z.number().int().min(1).nullable().default(null);

export const scheduleSlotResponseSchema = z.object({
  courseName: z.string().trim().min(1).max(120),
  weekday: z.number().int().min(1).max(7).nullable().default(null), // ISO: 1 = Monday
  startTime: optionalText(20), // "HH:MM" asked; checked by the code
  endTime: optionalText(20),
  location: optionalText(120),
  professor: optionalText(120),
  page,
});

// Fields not in the schema are dropped by z.object (it strips unknown keys).
export const scheduleResponseSchema = z.object({
  slots: z.array(scheduleSlotResponseSchema).max(80),
});

export type ScheduleResponse = z.infer<typeof scheduleResponseSchema>;
export type ScheduleSlotResponse = z.infer<typeof scheduleSlotResponseSchema>;

// The course names of the term go inside the instructions so the model copies
// them exactly when it recognizes one. They are serialized with
// JSON.stringify: a name with quotes or line breaks stays one item of a list.
export function scheduleInstructions(courseNames: string[]): string {
  const known =
    courseNames.length > 0
      ? `Disciplinas já cadastradas neste semestre: ${JSON.stringify(courseNames)}. Se uma disciplina do horário for uma destas, copie o nome exatamente como está nessa lista; se não for, copie o nome como está no arquivo.`
      : "Ainda não há disciplinas cadastradas neste semestre: copie os nomes como estão no arquivo.";
  return `Você lê o horário de aulas de um estudante brasileiro (print ou PDF) e transcreve as aulas semanais.

Para cada aula semanal, um item em "slots":
- courseName: nome da disciplina.
- weekday: dia da semana, de 1 (segunda) a 7 (domingo).
- startTime e endTime: horas de início e fim no formato HH:MM, 24 horas (por exemplo "08:00", "13:30").
- location: sala, bloco ou laboratório.
- professor: nome do professor, se aparecer.
- page: página do PDF.
Uma disciplina com aula em dois dias vira dois itens. Duas faixas no mesmo dia viram dois itens.

${known}

${COMMON_RULES}`;
}

export function requestSchedule(
  provider: AiProvider,
  input: { file: AiFile; courseNames: string[]; timeoutMs?: number; onAttempt?: AiRequest["onAttempt"]; cancelled?: AbortSignal },
): Promise<string> {
  return callAi(
    provider,
    {
      instructions: scheduleInstructions(input.courseNames),
      file: input.file,
      onAttempt: input.onAttempt,
      cancelled: input.cancelled,
      responseSchema: responseJsonSchema(scheduleResponseSchema),
    },
    input.timeoutMs,
  );
}

export function parseScheduleResponse(text: string): ParsedResponse<ScheduleResponse> {
  return parseAiResponse(scheduleResponseSchema, text);
}
