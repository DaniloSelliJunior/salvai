// What the Server Functions return to the forms, and helpers they share.
// No "use server" here: everything a "use server" file exports becomes
// callable from the browser, and these helpers are not meant to be.

import { z } from "zod";
import type { SaveResult } from "@/db/terms";
import type { FieldErrors } from "@/domain/schemas";

export type FormState = { errors: FieldErrors; done?: boolean };

export const NOT_FOUND: FormState = { errors: { form: "Não encontrado. Recarregue a página." } };

export function failure<T>(result: Extract<SaveResult<T>, { ok: false }>, duplicateMessage: string): FormState {
  return result.reason === "duplicate_name"
    ? { errors: { name: duplicateMessage } }
    : NOT_FOUND;
}

// IDs arrive from the page and could be tampered with: always re-check them.
export const isUuid = (value: string) => z.uuid().safeParse(value).success;
