import { and, asc, eq } from "drizzle-orm";
import type { Tx } from "./lessons";
import type { Db } from "./open";
import { type AiJobFlow, aiJobs, courses, materials, terms, users } from "./schema";

export type Material = typeof materials.$inferSelect;
export type NewMaterial = typeof materials.$inferInsert;

// The term, only if it belongs to the user.
export function findUserTerm(db: Db | Tx, userId: string, termId: string) {
  return db
    .select()
    .from(terms)
    .where(and(eq(terms.id, termId), eq(terms.userId, userId)))
    .get();
}

// The course, only if it belongs to that term.
export function findTermCourse(db: Db | Tx, termId: string, courseId: string) {
  return db
    .select()
    .from(courses)
    .where(and(eq(courses.id, courseId), eq(courses.termId, termId)))
    .get();
}

// An earlier material of the same user with the same contents, if any.
export function findDuplicate(db: Db, userId: string, sha256: string) {
  return db
    .select({
      id: materials.id,
      originalName: materials.originalName,
      uploadedAt: materials.uploadedAt,
      termName: terms.name,
      courseName: courses.name,
    })
    .from(materials)
    .innerJoin(terms, eq(terms.id, materials.termId))
    .leftJoin(courses, eq(courses.id, materials.courseId))
    .where(and(eq(terms.userId, userId), eq(materials.sha256, sha256)))
    .orderBy(asc(materials.uploadedAt))
    .get();
}
export type Duplicate = NonNullable<ReturnType<typeof findDuplicate>>;

// The material, only if it belongs to the user (through its term).
export function findUserMaterial(db: Db | Tx, userId: string, materialId: string) {
  return db
    .select({ material: materials })
    .from(materials)
    .innerJoin(terms, eq(terms.id, materials.termId))
    .where(and(eq(materials.id, materialId), eq(terms.userId, userId)))
    .get()?.material;
}

export type AiJob = typeof aiJobs.$inferSelect;

// The material and, when the student asked for it, its AI reading ("Ler
// horário", "Ler plano"), in one transaction: a reading never points to a
// material that failed to save. Accepting the privacy notice is saved in the
// same transaction, so it is recorded only together with a reading.
export function insertMaterial(
  db: Db,
  values: NewMaterial,
  reading?: { flow: AiJobFlow; acceptPrivacyFor?: string; now: Date },
): { material: Material; aiJob: AiJob | null } {
  return db.transaction(
    (tx) => {
      const material = tx.insert(materials).values(values).returning().get();
      if (!reading) return { material, aiJob: null };
      if (reading.acceptPrivacyFor) {
        tx.update(users)
          .set({ aiPrivacyAcceptedAt: reading.now })
          .where(eq(users.id, reading.acceptPrivacyFor))
          .run();
      }
      const aiJob = tx
        .insert(aiJobs)
        .values({ materialId: material.id, flow: reading.flow, createdAt: reading.now, updatedAt: reading.now })
        .returning()
        .get();
      return { material, aiJob };
    },
    { behavior: "immediate" },
  );
}
