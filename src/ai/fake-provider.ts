import { AiDailyLimitError, AiError, type AiErrorKind, type AiModelAttempt, type AiProvider, type AiRequest } from "./provider";

// A provider with scripted answers, for tests (they never call the real API,
// docs/especificacao.md section 11). Each call consumes the next reply; the requests are
// kept so a test can check what was sent.

// `attempts`: the models the reply says it tried (request.onAttempt), as a
// provider with a list of models would (stage 2, step 15).
export type FakeReply = (
  | { type: "text"; text: string }
  | { type: "error"; kind: AiErrorKind; message?: string }
  // The quota of the day is over (AiDailyLimitError), with the wait asked, if any.
  | { type: "daily_limit"; retryAfterMs?: number }
  // Never answers. By default it gives up when the signal aborts, like a real
  // HTTP client; with ignoreAbort it hangs for good, and only the race in
  // callAi() gets the caller out.
  | { type: "hang"; ignoreAbort?: boolean }
) & { attempts?: AiModelAttempt[] };

export class FakeAiProvider implements AiProvider {
  readonly requests: AiRequest[] = [];
  private readonly replies: FakeReply[];

  constructor(replies: FakeReply[]) {
    this.replies = [...replies];
  }

  async generate(request: AiRequest): Promise<string> {
    this.requests.push(request);
    const reply = this.replies.shift();
    if (!reply) throw new Error("FakeAiProvider: nenhuma resposta programada para esta chamada.");
    for (const attempt of reply.attempts ?? []) request.onAttempt?.(attempt);
    switch (reply.type) {
      case "text":
        return reply.text;
      case "error":
        throw new AiError(reply.kind, reply.message ?? `Falha simulada (${reply.kind}).`);
      case "daily_limit":
        throw new AiDailyLimitError(reply.retryAfterMs, 429);
      case "hang":
        return new Promise<string>((_, reject) => {
          if (reply.ignoreAbort) return;
          request.signal.addEventListener("abort", () => reject(new AiError("network", "Pedido cancelado.")), {
            once: true,
          });
        });
    }
  }
}

export const textReply = (text: string): FakeReply => ({ type: "text", text });
