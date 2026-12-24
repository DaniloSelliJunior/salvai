import { type GradingRuleResponse, type RuleAssessment, parseGradingRuleResponse, requestGradingRule } from "@/ai/grading-rule";
import {
  AiDailyLimitError,
  AiError,
  AiKeyRejectedError,
  AiNotConfiguredError,
  type AiProvider,
  describeAttempt,
} from "@/ai/provider";
import { UNSUPPORTED_RULE } from "@/domain/grading/rule-proposal";
import { KEY_REJECTED_MESSAGE, NOT_CONFIGURED_MESSAGE, dailyLimitMessage, failureMessage } from "@/domain/ai-retry";

// "Propor regra com IA" (docs/especificacao.md, section 11): one call, while the student
// waits. No queue, no ai_jobs row and no new attempt: the student presses the
// button again. Nothing is saved, and the log gets only the model, how it went
// and which fields were out of the format, never the text, a name nor the answer.

export type RuleProposalResult = { ok: true; response: GradingRuleResponse } | { ok: false; message: string };
export type RuleProposer = (text: string, assessments: readonly RuleAssessment[]) => Promise<RuleProposalResult>;

export const PROPOSAL_TIMEOUT_MS = 60_000;
export const NO_ANSWER_MESSAGE = "A IA não respondeu agora. Tente de novo em alguns minutos.";
export const OUT_OF_FORMAT_MESSAGE = "A IA respondeu fora do formato. Tente de novo ou monte a regra à mão.";

function messageOf(error: unknown): string {
  if (error instanceof AiNotConfiguredError) return NOT_CONFIGURED_MESSAGE;
  if (error instanceof AiKeyRejectedError) return KEY_REJECTED_MESSAGE;
  if (error instanceof AiDailyLimitError) return dailyLimitMessage(error.retryAfterMs ?? null);
  return error instanceof AiError && error.retryable ? NO_ANSWER_MESSAGE : failureMessage("permanent");
}

export function createRuleProposer(
  provider: AiProvider,
  log: (message: string) => void,
  timeoutMs = PROPOSAL_TIMEOUT_MS,
): RuleProposer {
  return async (text, assessments) => {
    let answer: string;
    try {
      answer = await requestGradingRule(provider, {
        text,
        assessments,
        timeoutMs,
        onAttempt: (attempt) => log(`Proposta de regra: ${describeAttempt(attempt)}.`),
      });
    } catch (error) {
      log(`Proposta de regra: falhou (${error instanceof AiError ? error.kind : "erro"}).`);
      return { ok: false, message: messageOf(error) };
    }
    const parsed = parseGradingRuleResponse(answer);
    log(`Proposta de regra: ${parsed.ok ? "pronta" : `resposta fora do formato (${parsed.logText})`}.`);
    if (!parsed.ok) return { ok: false, message: OUT_OF_FORMAT_MESSAGE };
    const { unsupportedReason } = parsed.data;
    if (unsupportedReason !== null) return { ok: false, message: `${UNSUPPORTED_RULE} A IA disse: ${unsupportedReason}` };
    return { ok: true, response: parsed.data };
  };
}

// The bridge to the provider of the AI processor, like ai-wake.ts: actions
// and src/instrumentation-node.ts are compiled into different bundles. What
// crosses it is a function that gives plain data, not the provider: there is
// one provider only, so what it knows about each model's daily quota serves
// both, and its error classes are never compared with copies from here.
const globalForAi = globalThis as unknown as { salvaiRuleProposer?: RuleProposer };

export function setRuleProposer(proposer: RuleProposer | undefined) {
  globalForAi.salvaiRuleProposer = proposer;
}

// Without one, the server is still starting.
export const askRuleProposal: RuleProposer = async (text, assessments) =>
  (await globalForAi.salvaiRuleProposer?.(text, assessments)) ?? { ok: false, message: NO_ANSWER_MESSAGE };
