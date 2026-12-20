import { and, eq, inArray } from "drizzle-orm";
import { generateLessons } from "../domain/generate-lessons";
import type { Db } from "./open";
import { courses, events, lessons, scheduleSlots, terms } from "./schema";

export type Lesson = typeof lessons.$inferSelect;

export type SyncResult = { added: number; removed: number };

// A transaction handed out by db.transaction().
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

// Brings the lessons table in line with the term's schedule slots and
// holidays, using generateLessons(). It compares by (slot, date): lessons that
// still exist keep their id, missing ones are added and the rest removed. That
// keeps future links (materials, from stage 4) on lessons that did not change.
// A schedule change from a date is two slots (replaceSlotFrom), so the same
// comparison leaves the past lessons alone.
//
// One synchronous transaction: better-sqlite3 refuses async functions here.
export function syncTermLessons(db: Db, termId: string): SyncResult {
  return db.transaction((tx) => syncTermLessonsIn(tx, termId), { behavior: "immediate" });
}

// The same, inside a transaction that is already open: the slot or holiday
// write and the recalculation then commit (or fail) together.
export function syncTermLessonsIn(tx: Tx, termId: string): SyncResult {
  const term = tx.select().from(terms).where(eq(terms.id, termId)).get();
  if (!term) throw new Error(`Semestre não encontrado: ${termId}`);

  const slots = tx
    .select({
      id: scheduleSlots.id,
      courseId: scheduleSlots.courseId,
      weekday: scheduleSlots.weekday,
      startTime: scheduleSlots.startTime,
      endTime: scheduleSlots.endTime,
      location: scheduleSlots.location,
      validFrom: scheduleSlots.validFrom,
      validUntil: scheduleSlots.validUntil,
    })
    .from(scheduleSlots)
    .where(eq(scheduleSlots.termId, termId))
    .all();

  const holidays = tx
    .select({ date: events.date })
    .from(events)
    .where(and(eq(events.termId, termId), eq(events.kind, "holiday")))
    .all()
    .map((event) => event.date);

  const wanted = generateLessons(term, slots, holidays);
  const key = (lesson: { slotId: string; date: string }) => `${lesson.slotId}|${lesson.date}`;
  const wantedKeys = new Set(wanted.map(key));

  const existing = tx
    .select({ id: lessons.id, slotId: lessons.slotId, date: lessons.date })
    .from(lessons)
    .innerJoin(courses, eq(courses.id, lessons.courseId))
    .where(eq(courses.termId, termId))
    .all();
  const existingKeys = new Set(existing.map(key));

  const toRemove = existing.filter((lesson) => !wantedKeys.has(key(lesson))).map((lesson) => lesson.id);
  const toAdd = wanted
    .filter((lesson) => !existingKeys.has(key(lesson)))
    .map((lesson) => ({ courseId: lesson.courseId, slotId: lesson.slotId, date: lesson.date }));

  // In chunks, to stay below SQLite's limit of variables per statement.
  for (let i = 0; i < toRemove.length; i += 500) {
    tx.delete(lessons).where(inArray(lessons.id, toRemove.slice(i, i + 500))).run();
  }
  for (let i = 0; i < toAdd.length; i += 100) {
    tx.insert(lessons).values(toAdd.slice(i, i + 100)).run();
  }
  return { added: toAdd.length, removed: toRemove.length };
}
