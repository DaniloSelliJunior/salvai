// What the Server Functions return to the forms, and helpers they share.
// No "use server" here: everything a "use server" file exports becomes
// callable from the browser, and these helpers are not meant to be.

import { z } from "zod";
import type { SaveResult } from "@/db/terms";
import type { FieldErrors } from "@/domain/schemas";

export type FormState = {
  errors: FieldErrors;
  done?: boolean;
  // Nothing was saved: it would erase the attendance mark or the
  // corrected hours of `lostMarks` lessons. Sending again with confirmLostMarks=true applies it.
  needsConfirmation?: boolean;
  lostMarks?: number;
  // The title and the button of that second step when no mark would be lost.
  question?: { title: string; confirm: string };
};

export const NOT_FOUND: FormState = { errors: { form: "Não encontrado. Recarregue a página." } };

export function failure<T>(result: Extract<SaveResult<T>, { ok: false }>, duplicateMessage: string): FormState {
  return result.reason === "duplicate_name"
    ? { errors: { name: duplicateMessage } }
    : NOT_FOUND;
}

// IDs arrive from the page and could be tampered with: always re-check them.
export const isUuid = (value: string) => z.uuid().safeParse(value).success;
