"use server";

// Server Functions of "Propor regra com IA", in the rule editor (docs/especificacao.md,
// section 7.6). The proposal only fills the form in the browser: saving is
// saveGradingRuleWithLinksAction, as always.

import type { GradingRuleResponse } from "@/ai/grading-rule";
import { NOT_FOUND, isUuid } from "@/actions/form-state";
import { getDb } from "@/db";
import { findCourseGrades } from "@/db/grades";
import { acceptAiPrivacy, getCurrentUser, hasAcceptedAiPrivacy } from "@/db/users";
import { askRuleProposal } from "@/services/propose-grading-rule";

export type RuleProposalAnswer =
  | { status: "proposed"; response: GradingRuleResponse }
  | { status: "privacy_required" } // the notice of the first use of the AI
  | { status: "failed"; message: string };

const failed = (message: string): RuleProposalAnswer => ({ status: "failed", message });

// Takes only the course: what is sent to the AI comes from the database, and of
// the assessments, only the name and the kind.
export async function proposeGradingRuleAction(courseId: string): Promise<RuleProposalAnswer> {
  const notFound = failed(NOT_FOUND.errors.form!);
  if (!isUuid(courseId)) return notFound;
  const user = await getCurrentUser();
  const db = await getDb();
  const found = findCourseGrades(db, user.id, courseId);
  if (!found) return notFound;
  if (!found.planRule) return failed("Esta disciplina não tem o texto da regra do plano.");
  if (!hasAcceptedAiPrivacy(db, user.id)) return { status: "privacy_required" };

  const result = await askRuleProposal(
    found.planRule.text,
    found.assessments.map(({ name, kind }) => ({ name, kind })),
  );
  return result.ok ? { status: "proposed", response: result.response } : failed(result.message);
}

export async function acceptAiPrivacyAction(): Promise<void> {
  const user = await getCurrentUser();
  acceptAiPrivacy(await getDb(), user.id, new Date());
}
