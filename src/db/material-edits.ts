import { and, count, eq, inArray } from "drizzle-orm";
import { cleanOriginalName } from "../domain/original-name";
import { findPlanRule } from "./grades";
import { findTermCourse, findUserMaterial } from "./materials";
import type { Db } from "./open";
import { aiJobs, assessments, courses, events, materials, scheduleSlots } from "./schema";

// Rename, move and delete a file (docs/especificacao.md, section 8). Each write is one
// transaction that checks the owner first.

export function renameMaterial(db: Db, userId: string, materialId: string, name: string): boolean {
  return db.transaction(
    (tx) => {
      if (!findUserMaterial(tx, userId, materialId)) return false;
      tx.update(materials).set({ originalName: cleanOriginalName(name) }).where(eq(materials.id, materialId)).run();
      return true;
    },
    { behavior: "immediate" },
  );
}

// To another course of the same term, or to the term (null). What was read
// from the file belongs to the course it was confirmed for and stays there.
export function moveMaterial(
  db: Db,
  userId: string,
  materialId: string,
  courseId: string | null,
): { ok: true } | { ok: false; reason: "not_found" | "course_not_found" } {
  return db.transaction(
    (tx) => {
      const material = findUserMaterial(tx, userId, materialId);
      if (!material) return { ok: false, reason: "not_found" };
      if (courseId !== null && !findTermCourse(tx, material.termId, courseId)) return { ok: false, reason: "course_not_found" };
      tx.update(materials).set({ courseId }).where(eq(materials.id, materialId)).run();
      return { ok: true };
    },
    { behavior: "immediate" },
  );
}

// Takes the file out of the database: its readings go (their drafts hold the
// rule copied from the plan); what came from it stays, without the source.
// Refused while the AI is reading it. The caller then removes the file on
// disk (services/delete-material.ts).
export function deleteMaterialRow(
  db: Db,
  userId: string,
  materialId: string,
): { ok: true } | { ok: false; reason: "not_found" | "being_read" } {
  return db.transaction(
    (tx) => {
      if (!findUserMaterial(tx, userId, materialId)) return { ok: false, reason: "not_found" };
      const running = tx
        .select({ id: aiJobs.id })
        .from(aiJobs)
        .where(and(eq(aiJobs.materialId, materialId), eq(aiJobs.status, "running")))
        .get();
      if (running) return { ok: false, reason: "being_read" };

      const noSource = { sourceMaterialId: null, sourcePage: null };
      tx.update(assessments).set(noSource).where(eq(assessments.sourceMaterialId, materialId)).run();
      tx.update(events).set(noSource).where(eq(events.sourceMaterialId, materialId)).run();
      tx.update(scheduleSlots).set({ sourceMaterialId: null }).where(eq(scheduleSlots.sourceMaterialId, materialId)).run();
      tx.delete(aiJobs).where(eq(aiJobs.materialId, materialId)).run();
      tx.delete(materials).where(eq(materials.id, materialId)).run();
      return { ok: true };
    },
    { behavior: "immediate" },
  );
}

// What the question before deleting must say: how many assessments lose their
// source, and whether a course of the term shows the rule copied from it.
export type MaterialUse = { assessments: number; planRule: boolean };

export function withUses<T extends { id: string; termId: string }>(db: Db, list: T[]): (T & { use: MaterialUse })[] {
  if (list.length === 0) return [];
  const read = new Map(
    db
      .select({ id: assessments.sourceMaterialId, total: count() })
      .from(assessments)
      .where(inArray(assessments.sourceMaterialId, list.map((material) => material.id)))
      .groupBy(assessments.sourceMaterialId)
      .all()
      .map((row) => [row.id, row.total]),
  );
  const termIds = [...new Set(list.map((material) => material.termId))];
  const plans = new Set(
    db
      .select({ id: courses.id })
      .from(courses)
      .where(inArray(courses.termId, termIds))
      .all()
      .map((course) => findPlanRule(db, course.id)?.materialId),
  );
  return list.map((material) => ({
    ...material,
    use: { assessments: read.get(material.id) ?? 0, planRule: plans.has(material.id) },
  }));
}
