import { brDate } from "@/domain/draft-flag";
import { nameKey } from "@/domain/name-key";
import { type ScheduleDraft, buildScheduleDraft } from "@/domain/schedule-draft";
import { type SyllabusDraft, buildSyllabusDraft } from "@/domain/syllabus-draft";
import { parseGradingRuleResponse, requestGradingRule } from "./grading-rule";
import { MEASURE_CASES, MEASURE_TERM, hasWords, type MeasureCase, type ScheduleCase, type SyllabusCase } from "./measure-cases";
import { type PlanRuleCase, planRuleFile, readPlanRule, readTextRule, scorePlanRule } from "./measure-plan-rules";
import { type RuleCase, scoreRule } from "./measure-rules";
import { AiDailyLimitError, AiError, type AiModelAttempt, type AiProvider, describeAttempt } from "./provider";
import { dailyLimitMessage } from "@/domain/ai-retry";
import { parseScheduleResponse, requestSchedule } from "./schedule";
import { parseSyllabusResponse, requestSyllabus } from "./syllabus";

// `npm run ai:measure` (docs/especificacao.md, section 11.5): reads each synthetic
// file with the chosen provider, through the SAME path as the app (our
// instructions and schema, the Zod check and the draft normalization), and
// compares the draft with the answer key. It prints the time, one line per
// check and the totals. Run by hand by the author: with Gemini it spends one
// call of the quota per file. With `-- --regras` it runs the text cases of
// measure-rules.ts instead ("Propor regra com IA"), and with `-- --planos-regra`
// the plans of measure-plan-rules.ts. The tests never call it with a real provider.
//
// What is read from the synthetic files can be printed (nothing in them is
// real); the key never is, and it never reaches this code.

export type Category =
  | "avaliação lida"
  | "data"
  | "sem data no plano"
  | "peso"
  | "tipo"
  | "página"
  | "item solto"
  | "item a mais"
  | "texto copiado"
  | "carga horária"
  | "horário lido"
  | "fim"
  | "local"
  | "disciplina"
  | "escala"
  | "aprovação"
  | "componente"
  | "nota mínima"
  | "grupo"
  | "parte"
  | "descarte"
  | "substitutiva"
  | "recuperação"
  | "regra"
  | "motivo"
  | "ligação"
  | "contradição";

export type AnyCase = MeasureCase | RuleCase | PlanRuleCase<"plan-rule"> | PlanRuleCase<"plan-rule-text">;
export type Check = { category: Category; ok: boolean; text: string };

export type CaseResult = {
  id: string;
  title: string;
  ms: number; // time of the call, failed or not
  failure: string | null; // the call or the answer failed: no checks
  checks: Check[];
  notes: string[]; // reported, not scored
};

// ---------------------------------------------------------------- scoring

const weightText = (weight: number | null) =>
  weight === null ? "sem peso" : `${String(Math.round(weight * 1000) / 10).replace(".", ",")}%`;
const dateText = (date: string | null) => (date === null ? "sem data" : brDate(date));
const kindText = (kind: string) => (kind === "exam" ? "prova" : "trabalho");
const listOf = <T,>(accepted: T | T[]) => (Array.isArray(accepted) ? accepted : [accepted]);

export function scoreSyllabus(draft: SyllabusDraft, testCase: SyllabusCase): Pick<CaseResult, "checks" | "notes"> {
  const checks: Check[] = [];
  const expected = testCase.expected;
  const left = [...draft.assessments];

  // Stages that weigh inside a project must not be assessments of their own.
  for (const read of [...left]) {
    const rule = expected.forbidden.find(({ words }) => words.some((word) => hasWords(read.name, word)));
    if (!rule) continue;
    left.splice(left.indexOf(read), 1);
    checks.push({ category: "item solto", ok: false, text: `"${read.name}" virou uma avaliação solta (${rule.reason})` });
  }

  for (const want of expected.assessments) {
    const found = left.find((read) => want.aliases.some((alias) => hasWords(read.name, alias)));
    if (!found) {
      checks.push({ category: "avaliação lida", ok: false, text: `${want.label}: não foi lida` });
      continue;
    }
    left.splice(left.indexOf(found), 1);
    checks.push({ category: "avaliação lida", ok: true, text: `${want.label}: lida como "${found.name}"` });

    const dates = listOf(want.date);
    const dateOk = dates.includes(found.date);
    if (dates.every((date) => date === null)) {
      checks.push({
        category: "sem data no plano",
        ok: dateOk,
        text: dateOk
          ? `${want.label}: sem data, como no plano`
          : `${want.label}: data inventada (${dateText(found.date)}, lida como "${found.dateText}"); o plano não traz data`,
      });
    } else {
      const wanted = dates.map(dateText).join(" ou ");
      checks.push({
        category: "data",
        ok: dateOk,
        text: dateOk
          ? `${want.label}: data ${dateText(found.date)}`
          : `${want.label}: data ${dateText(found.date)} (lida como "${found.dateText ?? ""}"), esperada ${wanted}`,
      });
    }

    const weightOk =
      want.weight === null ? found.weight === null : found.weight !== null && Math.abs(found.weight - want.weight) < 1e-9;
    checks.push({
      category: "peso",
      ok: weightOk,
      text: weightOk
        ? `${want.label}: peso ${weightText(found.weight)}`
        : `${want.label}: peso ${weightText(found.weight)} (lido como "${found.weightText ?? ""}"), esperado ${weightText(want.weight)}`,
    });

    const kindOk = found.kind === want.kind && !found.flags.some((flag) => flag.code === "kind_missing");
    checks.push({
      category: "tipo",
      ok: kindOk,
      text: kindOk ? `${want.label}: tipo ${kindText(want.kind)}` : `${want.label}: tipo não lido como ${kindText(want.kind)}`,
    });

    if (want.page !== null) {
      const pageOk = found.page === want.page;
      checks.push({
        category: "página",
        ok: pageOk,
        text: pageOk ? `${want.label}: página ${want.page}` : `${want.label}: página ${found.page ?? "vazia"}, esperada ${want.page}`,
      });
    }
  }

  for (const read of left) {
    checks.push({ category: "item a mais", ok: false, text: `"${read.name}" lido a mais (não está no gabarito)` });
  }

  for (const want of expected.literals) {
    const read = draft[want.field];
    if (read === null) {
      checks.push({ category: "texto copiado", ok: false, text: `${want.label}: não foi copiada` });
      continue;
    }
    const missing = want.mustContain.filter((piece) => !nameKey(read.text).includes(nameKey(piece)));
    checks.push({
      category: "texto copiado",
      ok: missing.length === 0,
      text:
        missing.length === 0
          ? `${want.label}: copiada`
          : `${want.label}: copiada sem ${missing.map((piece) => `"${piece}"`).join(", ")}`,
    });
    if (want.page !== null) {
      checks.push({
        category: "página",
        ok: read.page === want.page,
        text:
          read.page === want.page
            ? `${want.label}: página ${want.page}`
            : `${want.label}: página ${read.page ?? "vazia"}, esperada ${want.page}`,
      });
    }
  }

  // Hours in the plan that are not the workload (each class, the absence
  // limit) must not be taken for it; a plan without one must give none.
  const hours = draft.workload?.hours ?? null;
  const readAs = draft.workload?.text == null ? "não lida" : `lida como "${draft.workload.text}"`;
  const hoursText = (value: number | null) => (value === null ? "vazia" : `${value} h`);
  const workloadOk =
    hours === expected.workloadHours && (expected.workloadHours !== null || draft.workload?.text == null);
  checks.push({
    category: "carga horária",
    ok: workloadOk,
    text: workloadOk
      ? `carga horária: ${hoursText(hours)}`
      : `carga horária: ${hoursText(hours)} (${readAs}), esperada ${hoursText(expected.workloadHours)}`,
  });

  const notes = expected.notes.map(({ field, label, contains }) => {
    const text = draft[field]?.text ?? "";
    return `${label}: ${nameKey(text).includes(nameKey(contains)) ? "sim" : "não"}`;
  });
  return { checks, notes };
}

const WEEKDAY_NAMES = ["", "segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];

export function scoreSchedule(draft: ScheduleDraft, testCase: ScheduleCase): Pick<CaseResult, "checks" | "notes"> {
  const checks: Check[] = [];
  const left = [...draft.slots];

  for (const want of testCase.expected.slots) {
    const label = `${want.course}, ${WEEKDAY_NAMES[want.weekday]} ${want.startTime}`;
    const found = left.find(
      (read) =>
        nameKey(read.courseName) === nameKey(want.course) &&
        read.weekday === want.weekday &&
        read.startTime === want.startTime,
    );
    if (!found) {
      checks.push({ category: "horário lido", ok: false, text: `${label}: não foi lido` });
      continue;
    }
    left.splice(left.indexOf(found), 1);
    checks.push({ category: "horário lido", ok: true, text: `${label}: lido` });
    checks.push({
      category: "fim",
      ok: found.endTime === want.endTime,
      text:
        found.endTime === want.endTime
          ? `${label}: fim ${want.endTime}`
          : `${label}: fim ${found.endTime ?? `"${found.endText ?? ""}"`}, esperado ${want.endTime}`,
    });
    const locationOk = found.location !== null && nameKey(found.location) === nameKey(want.location);
    checks.push({
      category: "local",
      ok: locationOk,
      text: locationOk ? `${label}: local ${want.location}` : `${label}: local "${found.location ?? ""}", esperado ${want.location}`,
    });
    const linked = found.courseId !== null;
    checks.push({
      category: "disciplina",
      ok: linked === want.existing,
      text:
        linked === want.existing
          ? `${label}: ${want.existing ? "ligada à disciplina que o semestre já tem" : "proposta como disciplina nova"}`
          : `${label}: ${want.existing ? "não foi ligada à disciplina que o semestre já tem" : "ligada a uma disciplina que não é ela"}`,
    });
  }

  for (const read of left) {
    const day = read.weekday === null ? "sem dia" : WEEKDAY_NAMES[read.weekday];
    checks.push({
      category: "item a mais",
      ok: false,
      text: `"${read.courseName}", ${day} ${read.startTime ?? read.startText ?? ""}: lido a mais (não está no gabarito)`,
    });
  }
  return { checks, notes: [] };
}

// ---------------------------------------------------------------- running

// The quota of the day ran out: the remaining cases would fail the same way.
class DailyLimitReached {
  readonly retryAfterMs: number | null;
  constructor(retryAfterMs: number | null) {
    this.retryAfterMs = retryAfterMs;
  }
}

const courseId = (index: number) => `curso-${index + 1}`;

async function measureCase(
  provider: AiProvider,
  testCase: AnyCase,
  now: () => number,
  onAttempt: (attempt: AiModelAttempt) => void,
): Promise<CaseResult> {
  const base = { id: testCase.id, title: testCase.title };
  const send = () => {
    if (testCase.flow === "rule" || testCase.flow === "plan-rule-text") return requestGradingRule(provider, { text: testCase.text, onAttempt });
    const file = testCase.flow === "plan-rule" ? planRuleFile(testCase) : testCase.file();
    return testCase.flow === "schedule"
      ? requestSchedule(provider, { file, courseNames: testCase.courseNames, onAttempt })
      : requestSyllabus(provider, { file, onAttempt });
  };
  const started = now();
  let text: string;
  try {
    text = await send();
  } catch (error) {
    const ms = now() - started;
    if (error instanceof AiDailyLimitError) throw new DailyLimitReached(error.retryAfterMs ?? null);
    if (!(error instanceof AiError)) return { ...base, ms, failure: "erro inesperado", checks: [], notes: [] };
    const status = error.httpStatus ? ` (HTTP ${error.httpStatus})` : "";
    // The provider's explanation is fine here: what was sent is synthetic.
    const detail = error.detail ? `. Google: ${error.detail}` : "";
    return { ...base, ms, failure: `a chamada falhou: ${error.kind}${status}${detail}`, checks: [], notes: [] };
  }
  const ms = now() - started;

  if (testCase.flow === "rule" || testCase.flow === "plan-rule-text") {
    const parsed = parseGradingRuleResponse(text);
    if (!parsed.ok) return { ...base, ms, failure: parsed.message, checks: [], notes: [] };
    const score =
      testCase.flow === "rule" ? scoreRule(parsed.data, testCase) : scorePlanRule(readTextRule(parsed.data, testCase), testCase);
    return { ...base, ms, failure: null, ...score };
  }
  if (testCase.flow === "schedule") {
    const parsed = parseScheduleResponse(text);
    if (!parsed.ok) return { ...base, ms, failure: parsed.message, checks: [], notes: [] };
    const draft = buildScheduleDraft(parsed.data, {
      term: MEASURE_TERM,
      courses: testCase.courseNames.map((name, index) => ({ id: courseId(index), name })),
      existingSlots: [],
    });
    return { ...base, ms, failure: null, ...scoreSchedule(draft, testCase) };
  }
  const parsed = parseSyllabusResponse(text);
  if (!parsed.ok) return { ...base, ms, failure: parsed.message, checks: [], notes: [] };
  const draft = buildSyllabusDraft(parsed.data, {
    term: MEASURE_TERM,
    courses: testCase.flow === "syllabus" ? [{ id: courseId(0), name: testCase.courseName }] : [{ id: courseId(0), name: "Disciplina Exemplo" }],
    materialCourseId: courseId(0),
  });
  if (testCase.flow === "plan-rule") {
    const score = scorePlanRule(readPlanRule(draft), testCase);
    if (parsed.ruleLogText) score.notes.push(`a regra veio fora do formato: ${parsed.ruleLogText}`);
    return { ...base, ms, failure: null, ...score };
  }
  return { ...base, ms, failure: null, ...scoreSyllabus(draft, testCase) };
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(1).replace(".", ",")} s`;

// Runs the cases one after the other (one call each, no new attempts: a 429
// or a 503 shows up as a failed file; run again later or with --only). When
// the quota of the day runs out, it stops and says so: the cases left are
// not run, and not listed as failed.
export async function runMeasure(
  provider: AiProvider,
  print: (line: string) => void,
  options: { only?: string; cases?: AnyCase[]; now?: () => number } = {},
): Promise<CaseResult[]> {
  const now = options.now ?? (() => performance.now());
  const all: AnyCase[] = options.cases ?? MEASURE_CASES;
  const cases = options.only ? all.filter((testCase) => testCase.id === options.only) : all;
  if (cases.length === 0) {
    print(`Nenhum caso com o nome "${options.only}". Casos: ${all.map((testCase) => testCase.id).join(", ")}.`);
    return [];
  }

  const results: CaseResult[] = [];
  for (const [index, testCase] of cases.entries()) {
    let result: CaseResult;
    // Which model answered this file (and which were tried before it).
    const attempts: string[] = [];
    const onAttempt = (attempt: AiModelAttempt) => attempts.push(describeAttempt(attempt));
    try {
      result = await measureCase(provider, testCase, now, onAttempt);
    } catch (error) {
      if (!(error instanceof DailyLimitReached)) throw error;
      const left = cases.slice(index).map((c) => c.id);
      if (attempts.length > 0) {
        print("");
        print(`${testCase.title} [${testCase.id}]`);
        for (const attempt of attempts) print(`  ${attempt}`);
      }
      print("");
      print(`Parado: ${dailyLimitMessage(error.retryAfterMs)}`);
      print(`Não rodaram (nada foi medido neles): ${left.join(", ")}.`);
      break;
    }
    results.push(result);
    print("");
    print(`${result.title} [${result.id}]`);
    for (const attempt of attempts) print(`  ${attempt}`);
    print(`  tempo: ${seconds(result.ms)}`);
    if (result.failure) {
      print(`  FALHOU: ${result.failure}`);
      continue;
    }
    for (const check of result.checks) print(`  ${check.ok ? "certo " : "ERRADO"}  ${check.text}`);
    for (const note of result.notes) print(`  (só informação) ${note}`);
    const right = result.checks.filter((check) => check.ok).length;
    print(`  resultado: ${right} de ${result.checks.length} conferências certas`);
  }

  print("");
  print("Totais");
  const checks = results.flatMap((result) => result.checks);
  const categories = [...new Set(checks.map((check) => check.category))];
  for (const category of categories) {
    const inCategory = checks.filter((check) => check.category === category);
    const right = inCategory.filter((check) => check.ok).length;
    // "item solto" and "item a mais" only exist as errors: count them.
    if (category === "item solto" || category === "item a mais") print(`  ${category}: ${inCategory.length}`);
    else print(`  ${category}: ${right} de ${inCategory.length}`);
  }
  const failed = results.filter((result) => result.failure);
  if (failed.length > 0) print(`  casos que falharam: ${failed.map((result) => result.id).join(", ")}`);
  const total = checks.length;
  print(`  conferências certas: ${checks.filter((check) => check.ok).length} de ${total}`);
  print(`  tempo total: ${seconds(results.reduce((sum, result) => sum + result.ms, 0))}`);
  return results;
}
