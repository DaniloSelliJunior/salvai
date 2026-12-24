import { eq } from "drizzle-orm";
import {
  AiDailyLimitError,
  AiError,
  type AiFile,
  AiKeyRejectedError,
  type AiModelAttempt,
  AiNotConfiguredError,
  type AiProvider,
  DEFAULT_AI_TIMEOUT_MS,
  describeAttempt,
} from "@/ai/provider";
import { parseScheduleResponse, requestSchedule } from "@/ai/schedule";
import { parseSyllabusResponse, requestSyllabus } from "@/ai/syllabus";
import {
  type ClaimedJob,
  type JobOutcome,
  acquireAiJobsLock,
  claimNextAiJob,
  finishAiJob,
  nextAiJobDueAt,
  releaseAiJobsLock,
  wasCancelled,
} from "@/db/ai-jobs";
import type { Db } from "@/db/open";
import { courses, materials, scheduleSlots, terms } from "@/db/schema";
import {
  type AiFailureKind,
  KEY_REJECTED_MESSAGE,
  NOT_CONFIGURED_MESSAGE,
  dailyLimitMessage,
  decideAfterFailure,
  failureMessage,
} from "@/domain/ai-retry";
import { AI_MAX_FILE_BYTES, TOO_LARGE_FOR_AI_MESSAGE } from "@/domain/ai-reading";
import { buildScheduleDraft } from "@/domain/schedule-draft";
import { buildSyllabusDraft } from "@/domain/syllabus-draft";
import { FileNotFoundError, type FileStorage } from "@/storage/file-storage";

// The AI reading processor (docs/especificacao.md, section 11.3): one reading at a
// time, and one processor only, thanks to the lock in the database. It never
// logs the file content or the AI answer: only ids, flows, error kinds and,
// for an answer out of the format, which fields failed (never what they had).

export type ProcessorDeps = {
  db: Db;
  storage: FileStorage;
  provider: AiProvider;
  ownerId: string; // a new id per process start
  now: () => number; // ms
  sleep: (ms: number, signal: AbortSignal) => Promise<void>;
  random: () => number; // [0, 1)
  log: (message: string) => void;
  // The lock lasts longer than one reading (the AI call stops at
  // timeoutMs), and it is renewed before and after each one and while idle.
  lockTtlMs?: number;
  idleMs?: number; // how often an idle processor looks for new readings
  timeoutMs?: number;
};

export const DEFAULT_LOCK_TTL_MS = 5 * 60_000;
export const DEFAULT_IDLE_MS = 10_000;

export type StepResult = "locked" | "idle" | "processed" | "cancelled" | "lost_lock" | "save_failed";

export function createAiProcessor(deps: ProcessorDeps) {
  const lockTtlMs = deps.lockTtlMs ?? DEFAULT_LOCK_TTL_MS;
  const idleMs = deps.idleMs ?? DEFAULT_IDLE_MS;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_AI_TIMEOUT_MS;

  const renewLock = (betweenReadings = false) => {
    const lock = acquireAiJobsLock(deps.db, {
      ownerId: deps.ownerId,
      now: deps.now(),
      ttlMs: lockTtlMs,
      random: deps.random(),
      betweenReadings,
    });
    if (lock.requeued > 0)
      deps.log(`Processador de IA: ${lock.fresh ? "trava obtida; " : ""}${lock.requeued} leitura(s) interrompida(s) voltaram para a fila.`);
    if (lock.failed > 0)
      deps.log(`Processador de IA: ${lock.failed} leitura(s) interrompida(s) cinco vezes foram para o cadastro manual.`);
    return lock.held;
  };

  // cancel() lets go of the call of the reading that is running, if it is this
  // one: the connection closes and the loop goes on to the next reading. The
  // database already says it is cancelled (src/services/cancel-reading.ts).
  let current: { jobId: string; controller: AbortController } | null = null;
  function cancel(jobId: string) {
    if (current?.jobId === jobId) current.controller.abort();
  }

  // At most one reading. Exported for the tests, which drive it step by step.
  async function step(): Promise<StepResult> {
    // Also puts back in the queue a reading of ours whose result was not saved.
    if (!renewLock(true)) return "locked";
    const job = claimNextAiJob(deps.db, deps.ownerId, deps.now());
    if (!job) return "idle";

    let outcome: JobOutcome;
    const controller = new AbortController();
    current = { jobId: job.id, controller };
    try {
      outcome = await runJob(job, controller.signal);
    } catch (error) {
      // A bug in our code or a database error: no retry, manual entry.
      // Only the error name goes to the log (a message could quote content).
      deps.log(`Processador de IA: erro inesperado na leitura ${job.id} (${(error as Error)?.name ?? "erro"}).`);
      outcome = failure(job, "permanent", "Erro inesperado ao processar a leitura.");
    } finally {
      current = null;
    }

    // Renew before saving: a reading slower than expected must not lose the
    // lock between the call and the save.
    let saved: boolean;
    try {
      renewLock();
      saved = finishAiJob(deps.db, deps.ownerId, job.id, deps.now(), outcome);
    } catch (error) {
      // Still "running": the next step counts the attempt and requeues it.
      deps.log(`Processador de IA: o resultado da leitura ${job.id} não pôde ser gravado (${(error as Error)?.name ?? "erro"}).`);
      return "save_failed";
    }
    if (!saved && wasCancelled(deps.db, job.id)) {
      deps.log(`Processador de IA: leitura ${job.id} (${job.flow}) cancelada; nada foi gravado.`);
      return "cancelled";
    }
    if (!saved) {
      deps.log(`Processador de IA: leitura ${job.id} descartada; outro processador assumiu a trava.`);
      return "lost_lock";
    }
    deps.log(
      outcome.status === "awaiting_review"
        ? `Processador de IA: leitura ${job.id} (${job.flow}) pronta para revisão.`
        : `Processador de IA: leitura ${job.id} (${job.flow}) falhou (${outcome.errorKind}); ${outcome.status === "pending" ? "nova tentativa agendada" : "cadastro manual"}.`,
    );
    return "processed";
  }

  function failure(job: ClaimedJob, kind: AiFailureKind, message = failureMessage(kind)): JobOutcome {
    return { ...decideAfterFailure(job, kind, deps.now(), deps.random()), errorKind: kind, error: message };
  }

  function outOfFormat(job: ClaimedJob, fields: string): JobOutcome {
    deps.log(`Processador de IA: leitura ${job.id} (${job.flow}): resposta fora do formato (${fields}).`);
    return failure(job, "invalid_response");
  }

  async function runJob(job: ClaimedJob, cancelled: AbortSignal): Promise<JobOutcome> {
    if (job.sizeBytes > AI_MAX_FILE_BYTES) {
      return failure(job, "permanent", TOO_LARGE_FOR_AI_MESSAGE);
    }
    let bytes: Uint8Array;
    try {
      bytes = await readAll(deps.storage, job.materialId);
    } catch (error) {
      if (error instanceof FileNotFoundError) return failure(job, "permanent", "O arquivo não foi encontrado na pasta de dados.");
      throw error;
    }
    const file: AiFile = { bytes, mimeType: job.mimeType };
    const term = deps.db.select().from(terms).where(eq(terms.id, job.termId)).get();
    if (!term) throw new Error("term not found");
    const termCourses = deps.db
      .select({ id: courses.id, name: courses.name })
      .from(courses)
      .where(eq(courses.termId, term.id))
      .orderBy(courses.createdAt, courses.name)
      .all();
    const period = { startDate: term.startDate, endDate: term.endDate };

    // Which model answered (or was skipped): only its name and HTTP status.
    const onAttempt = (attempt: AiModelAttempt) =>
      deps.log(`Processador de IA: leitura ${job.id} (${job.flow}): ${describeAttempt(attempt)}.`);
    let text: string;
    try {
      text =
        job.flow === "schedule"
          ? await requestSchedule(deps.provider, { file, courseNames: termCourses.map((c) => c.name), timeoutMs, onAttempt, cancelled })
          : await requestSyllabus(deps.provider, { file, timeoutMs, onAttempt, cancelled });
    } catch (error) {
      if (error instanceof AiNotConfiguredError) return failure(job, "permanent", NOT_CONFIGURED_MESSAGE);
      if (error instanceof AiKeyRejectedError) return failure(job, "permanent", KEY_REJECTED_MESSAGE);
      // No retry: waits of minutes do not help with a quota of the day.
      if (error instanceof AiDailyLimitError)
        return failure(job, "permanent", dailyLimitMessage(error.retryAfterMs ?? null));
      if (error instanceof AiError) return failure(job, error.kind);
      throw error;
    }

    if (job.flow === "schedule") {
      const parsed = parseScheduleResponse(text);
      if (!parsed.ok) return outOfFormat(job, parsed.logText);
      const existingSlots = deps.db
        .select({
          courseId: scheduleSlots.courseId,
          weekday: scheduleSlots.weekday,
          startTime: scheduleSlots.startTime,
          endTime: scheduleSlots.endTime,
          validFrom: scheduleSlots.validFrom,
          validUntil: scheduleSlots.validUntil,
        })
        .from(scheduleSlots)
        .where(eq(scheduleSlots.termId, term.id))
        .all();
      const draft = buildScheduleDraft(parsed.data, { term: period, courses: termCourses, existingSlots });
      return { status: "awaiting_review", draft };
    }
    const parsed = parseSyllabusResponse(text);
    if (!parsed.ok) return outOfFormat(job, parsed.logText);
    if (parsed.ruleLogText)
      deps.log(`Processador de IA: leitura ${job.id} (${job.flow}): regra de média fora do formato (${parsed.ruleLogText}); a leitura segue sem ela.`);
    // Where the file is now: the student may have moved it during the reading.
    const material = deps.db
      .select({ courseId: materials.courseId })
      .from(materials)
      .where(eq(materials.id, job.materialId))
      .get();
    const draft = buildSyllabusDraft(parsed.data, {
      term: period,
      courses: termCourses,
      materialCourseId: material?.courseId ?? null,
    });
    return { status: "awaiting_review", draft };
  }

  // wake() cuts the current sleep short, so a reading just created starts
  // at once instead of after up to idleMs. Called while a step is running, it
  // makes the loop skip the next sleep, so the call is never lost.
  let wakeRequested = false;
  let sleeping: AbortController | null = null;
  function wake() {
    wakeRequested = true;
    sleeping?.abort();
  }

  // Runs until the signal aborts: one reading after another, then sleeps
  // until the next one is due (at most idleMs, so new readings are seen).
  async function run(signal: AbortSignal): Promise<void> {
    deps.log("Processador de IA iniciado.");
    while (!signal.aborted) {
      wakeRequested = false;
      let wait = idleMs;
      try {
        const result = await step();
        if (result === "processed" || result === "cancelled" || result === "lost_lock") continue;
        if (result === "locked") wait = Math.min(idleMs * 3, lockTtlMs);
        if (result === "idle") {
          const due = nextAiJobDueAt(deps.db);
          if (due !== null) wait = Math.max(0, Math.min(wait, due - deps.now()));
        }
      } catch (error) {
        deps.log(`Processador de IA: erro no laço (${(error as Error)?.name ?? "erro"}).`);
      }
      if (wakeRequested) continue;
      sleeping = new AbortController();
      await deps.sleep(wait, AbortSignal.any([signal, sleeping.signal]));
      sleeping = null;
    }
    releaseAiJobsLock(deps.db, deps.ownerId);
    deps.log("Processador de IA parado.");
  }

  return { step, run, wake, cancel };
}

async function readAll(storage: FileStorage, id: string): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = (await storage.read(id)).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}
