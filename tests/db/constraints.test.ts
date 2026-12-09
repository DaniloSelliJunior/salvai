import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { nameFields } from "../../src/domain/name-key";
import type { Db } from "../../src/db/open";
import { courses, materials, terms } from "../../src/db/schema";
import { ensureSingleUser } from "../../src/db/users";
import { createTestDb } from "../helpers/test-db";

let ctx: ReturnType<typeof createTestDb>;
let db: Db;
let userId: string;

beforeEach(() => {
  ctx = createTestDb();
  db = ctx.db;
  userId = ensureSingleUser(db).id;
});

afterEach(() => ctx.cleanup());

function addTerm(name: string, startDate = "2027-02-01", endDate = "2027-07-01") {
  return db
    .insert(terms)
    .values({ userId, ...nameFields(name), startDate, endDate })
    .returning()
    .get();
}

function addCourse(termId: string, name: string) {
  return db
    .insert(courses)
    .values({ termId, ...nameFields(name) })
    .returning()
    .get();
}

function addMaterial(termId: string, courseId: string | null) {
  return db
    .insert(materials)
    .values({
      termId,
      courseId,
      originalName: "plano.pdf",
      mimeType: "application/pdf",
      sizeBytes: 10,
      sha256: "abc",
      reviewStatus: "confirmed",
    })
    .returning()
    .get();
}

describe("material and course must share the term", () => {
  it("accepts a course from the same term", () => {
    const term = addTerm("2027/1");
    const course = addCourse(term.id, "Cálculo");
    expect(addMaterial(term.id, course.id).courseId).toBe(course.id);
  });

  it("accepts a term-wide material without course", () => {
    const term = addTerm("2027/1");
    expect(addMaterial(term.id, null).courseId).toBeNull();
  });

  it("rejects a course from another term", () => {
    const term1 = addTerm("2027/1", "2027-02-01", "2027-07-01");
    const term2 = addTerm("2027/2", "2027-08-01", "2027-12-15");
    const courseOfTerm2 = addCourse(term2.id, "Cálculo");
    expect(() => addMaterial(term1.id, courseOfTerm2.id)).toThrow(
      /FOREIGN KEY constraint failed/,
    );
  });
});

describe("unique names", () => {
  it("rejects a term name repeated by the same user, ignoring case, accents and outer spaces", () => {
    addTerm("Verão 2027");
    expect(() => addTerm("  verao 2027 ")).toThrow(/UNIQUE constraint failed/);
  });

  it("rejects a course name repeated in the same term", () => {
    const term = addTerm("2027/1");
    addCourse(term.id, "Programação I");
    expect(() => addCourse(term.id, "PROGRAMACAO I")).toThrow(
      /UNIQUE constraint failed/,
    );
  });

  it("allows the same course name in different terms", () => {
    const term1 = addTerm("2027/1", "2027-02-01", "2027-07-01");
    const term2 = addTerm("2027/2", "2027-08-01", "2027-12-15");
    addCourse(term1.id, "Cálculo");
    expect(addCourse(term2.id, "Cálculo").name).toBe("Cálculo");
  });

  it("rejects a course name that differs only by repeated inner spaces", () => {
    const term = addTerm("2027/1");
    addCourse(term.id, "Cálculo I");
    expect(() => addCourse(term.id, "Cálculo   I")).toThrow(
      /UNIQUE constraint failed/,
    );
  });

  it("keeps the original name for display, without outer spaces", () => {
    const term = addTerm("2027/1");
    const course = addCourse(term.id, "  Álgebra Linear ");
    expect(course.name).toBe("Álgebra Linear");
    expect(course.nameKey).toBe("algebra linear");
  });
});

describe("RESTRICT on delete", () => {
  it("blocks deleting a term that has any course, even without material", () => {
    const term = addTerm("2027/1");
    addCourse(term.id, "Cálculo");
    expect(() => db.delete(terms).where(eq(terms.id, term.id)).run()).toThrow(
      /FOREIGN KEY constraint failed/,
    );
  });

  it("blocks deleting a course that has material", () => {
    const term = addTerm("2027/1");
    const course = addCourse(term.id, "Cálculo");
    addMaterial(term.id, course.id);
    expect(() =>
      db.delete(courses).where(eq(courses.id, course.id)).run(),
    ).toThrow(/FOREIGN KEY constraint failed/);
  });

  it("allows deleting an empty term", () => {
    const term = addTerm("2027/1");
    db.delete(terms).where(eq(terms.id, term.id)).run();
    expect(db.select().from(terms).all()).toHaveLength(0);
  });
});

describe("terms", () => {
  it("rejects an end date that is not after the start date", () => {
    expect(() => addTerm("2027/1", "2027-07-01", "2027-02-01")).toThrow(
      /CHECK constraint failed/,
    );
  });
});
