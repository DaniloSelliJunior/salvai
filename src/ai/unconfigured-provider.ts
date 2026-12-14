import { AiError, type AiProvider } from "./provider";

// Used while no real provider is configured (the Gemini one comes in stage 2,
// step 11). Every reading fails at once as "permanent", so it goes to manual
// entry instead of waiting in the queue (principle 4).
export class UnconfiguredAiProvider implements AiProvider {
  async generate(): Promise<string> {
    throw new AiError("permanent", "Nenhum provedor de IA configurado.");
  }
}
