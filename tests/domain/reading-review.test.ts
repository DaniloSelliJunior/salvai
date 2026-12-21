import { describe, expect, it } from "vitest";
import {
  CREATE_COURSE,
  assessmentCorrectionErrors,
  assessmentFormValues,
  correctAssessment,
  correctSlot,
  initialCourseLinks,
  readingDraft,
  reviewSchedule,
  reviewSyllabus,
  scheduleConfirmation,
  scheduleReviewItems,
  reviewWorkload,
  syllabusConfirmation,
  workloadReviewState,
  syllabusReviewItems,
} from "@/domain/reading-review";
import { buildScheduleDraft } from "@/domain/schedule-draft";
import { buildSyllabusDraft } from "@/domain/syllabus-draft";

const term = { startDate: "2026-08-03", endDate: "2026-12-11" };
const CALC = "11111111-1111-4111-8111-111111111111";
const ALGO = "22222222-2222-4222-8222-222222222222";
const courses = [
  { id: CALC, name: "Cálculo I" },
  { id: ALGO, name: "Algoritmos" },
];

const assessment = (fields: Record<string, unknown>) => ({
  name: "P1",
  kind: "exam",
  dateText: "02/10",
  weightText: "30%",
  page: 2,
  ...fields,
});

function syllabus(list: Record<string, unknown>[]) {
  const draft = buildSyllabusDraft(
    {
      courseName: "Cálculo I",
      professor: null,
      workloadText: null,
      workloadPage: null,
      assessments: list.map(assessment) as never,
      gradingRule: null,
      absenceLimit: null,
    },
    { term, courses, materialCourseId: CALC },
  );
  return syllabusReviewItems(draft);
}

const review = (items: ReturnType<typeof syllabus>, takenNames: string[] = [], courseId: string | null = CALC) =>
  reviewSyllabus(items, { term, courseId, takenNames });

describe("reviewSyllabus", () => {
  it("lets a clean plan be confirmed, with the weights in the format of the manual entry", () => {
    const items = syllabus([{}, { name: "P2", dateText: "06/11", weightText: "70%" }]);
    const result = review(items);
    expect(result.pendingCount).toBe(0);
    expect(result.canConfirm).toBe(true);
    expect(result.weightsWarning).toBeNull();
    expect(syllabusConfirmation(result, CALC, " 60 ")).toEqual({
      courseId: CALC,
      workload: "60",
      items: [
        { name: "P1", kind: "exam", date: "2026-10-02", weight: "30", page: 2 },
        { name: "P2", kind: "exam", date: "2026-11-06", weight: "70", page: 2 },
      ],
    });
  });

  it("offers 'Está certo assim' only for optional marks, and accepting frees the item", () => {
    const items = syllabus([{ name: "T1", kind: "assignment", dateText: null, weightText: "peso 3" }]);
    const first = review(items).items[0];
    expect(first.flags.map((flag) => flag.code)).toEqual(["date_missing", "weight_unrecognized"]);
    expect(first.acceptable).toBe(true);
    expect(first.pending).toBe(true);

    const accepted = review([{ ...items[0], accepted: true }]);
    expect(accepted.items[0].pending).toBe(false);
    expect(accepted.canConfirm).toBe(true);
    // Saved empty: no date, no weight.
    expect(syllabusConfirmation(accepted, CALC, "").items[0]).toMatchObject({ date: "", weight: "" });
  });

  it("blocks a date outside the term: no 'Está certo assim', never dropped", () => {
    const items = syllabus([{ dateText: "02/10/2025" }]);
    const result = review([{ ...items[0], accepted: true }]);
    expect(result.items[0].flags.map((flag) => flag.code)).toEqual(["date_outside_term"]);
    expect(result.items[0].acceptable).toBe(false);
    expect(result.items[0].pending).toBe(true);
    expect(result.items[0].date).toBe("2025-10-02");
    expect(result.canConfirm).toBe(false);
  });

  it("blocks an unrecognized date, an invalid weight and a missing kind", () => {
    const items = syllabus([
      { dateText: "semana 5" },
      { name: "P2", weightText: "150%" },
      { name: "P3", kind: null },
    ]);
    const result = review(items.map((item) => ({ ...item, accepted: true })));
    expect(result.items.map((item) => [item.flags.map((flag) => flag.code), item.acceptable, item.pending])).toEqual([
      [["date_unrecognized"], false, true],
      [["weight_invalid"], false, true],
      [["kind_missing"], false, true],
    ]);
    expect(result.canConfirm).toBe(false);
  });

  it("turns a date cleared in the form into 'sem data', which may be accepted", () => {
    const [item] = syllabus([{ dateText: "02/10/2025" }]);
    const corrected = correctAssessment(item, { name: "P1", kind: "exam", date: "", weight: "30" });
    const result = review([corrected]);
    expect(result.items[0].flags.map((flag) => flag.code)).toEqual(["date_missing"]);
    expect(result.items[0].acceptable).toBe(true);
    expect(result.canConfirm).toBe(true);
    // Saved without a date, so without an event.
    expect(syllabusConfirmation(result, CALC, "").items[0]).toMatchObject({ date: "" });
  });

  it("compares names like the manual entry: no difference of case, accents or spaces", () => {
    const items = syllabus([{ name: "Prova Única" }, { name: "  prova  unica", weightText: "70%" }]);
    expect(review(items).items.map((item) => item.flags.map((flag) => flag.code))).toEqual([
      ["duplicate_name"],
      ["duplicate_name"],
    ]);
    const taken = review(syllabus([{ name: "PROVA ÚNICA" }]), ["prova unica"]).items[0];
    expect(taken.flags.map((flag) => flag.code)).toEqual(["name_taken"]);
    expect(taken.acceptable).toBe(false);
  });

  it("blocks a name the course already has, and two equal names in the reading", () => {
    const items = syllabus([{}, { name: "p1 ", weightText: "70%" }, { name: "P2", weightText: "70%" }]);
    const result = review(items, ["p2"]);
    expect(result.items.map((item) => item.flags.map((flag) => flag.code))).toEqual([
      ["duplicate_name"],
      ["duplicate_name"],
      ["name_taken"],
    ]);
    expect(result.pendingCount).toBe(3);
  });

  it("leaves an excluded item out of the count, the duplicates and the weights", () => {
    const items = syllabus([{}, { name: "P1", weightText: "70%", dateText: "02/10/2025" }]);
    const result = review([items[0], { ...items[1], included: false }]);
    expect(result.items[0].flags).toEqual([]);
    expect(result.items[1].pending).toBe(false);
    expect(result.includedCount).toBe(1);
    expect(result.weightsWarning).toBe("Os pesos somam 30%, não 100%.");
    expect(syllabusConfirmation(result, CALC, "").items).toHaveLength(1);
  });

  it("warns, without blocking, when the weights do not add up to 100%", () => {
    const result = review(syllabus([{ weightText: "40%" }]));
    expect(result.weightsWarning).toBe("Os pesos somam 40%, não 100%.");
    expect(result.canConfirm).toBe(true);
  });

  it("blocks until a course is chosen", () => {
    const result = review(syllabus([{}]), [], null);
    expect(result.courseMissing).toBe(true);
    expect(result.canConfirm).toBe(false);
  });

  it("recomputes the marks of a correction with the rules of the draft", () => {
    const [item] = syllabus([{ name: "T1", dateText: "semana 5", weightText: "peso 3" }]);
    const reviewed = review([item]).items[0];
    expect(assessmentFormValues(reviewed)).toEqual({ name: "T1", kind: "exam", date: "", weight: "" });

    const fixed = correctAssessment(item, { name: " T1 ", kind: "assignment", date: "2026-10-20", weight: "12,5" });
    const result = review([fixed]);
    expect(result.items[0]).toMatchObject({ name: "T1", savedKind: "assignment", date: "2026-10-20", weight: 0.125, flags: [] });
    expect(result.canConfirm).toBe(true);

    // A date outside the term typed in the correction keeps blocking.
    const outside = review([correctAssessment(item, { name: "T1", kind: "exam", date: "2027-03-01", weight: "" })]);
    expect(outside.items[0].flags.map((flag) => flag.code)).toEqual(["date_outside_term", "weight_missing"]);
    expect(outside.items[0].pending).toBe(true);
  });

  it("refuses a correction with a typo instead of saving it empty", () => {
    expect(assessmentCorrectionErrors({ name: "", kind: "exam", date: "31/02", weight: "abc" })).toEqual({
      name: "Informe o nome da avaliação.",
      date: "Informe uma data válida (dd/mm/aaaa).",
      weight: "Informe o peso em %, maior que 0 e até 100 (ex.: 30).",
    });
    expect(assessmentCorrectionErrors({ name: "P1", kind: "exam", date: "", weight: "0" }).weight).toBeDefined();
    expect(assessmentCorrectionErrors({ name: "P1", kind: "exam", date: "", weight: "" })).toEqual({});
  });
});

const slot = (fields: Record<string, unknown>) => ({
  courseName: "Cálculo I",
  weekday: 1,
  startTime: "08:00",
  endTime: "10:00",
  location: null,
  professor: null,
  page: null,
  ...fields,
});

function schedule(list: Record<string, unknown>[], existingSlots = [] as Parameters<typeof buildScheduleDraft>[1]["existingSlots"]) {
  const draft = buildScheduleDraft({ slots: list.map(slot) as never }, { term, courses, existingSlots });
  return { draft, items: scheduleReviewItems(draft), links: initialCourseLinks(draft) };
}

describe("reviewSchedule", () => {
  const existing = { courseId: CALC, weekday: 3, startTime: "08:00", endTime: "10:00", validFrom: null, validUntil: null };

  it("blocks every mark, with no 'Está certo assim'", () => {
    const { items, links } = schedule([{ weekday: null }, { startTime: "10:00", endTime: "09:00" }]);
    const result = reviewSchedule(
      items.map((item) => ({ ...item, accepted: true })),
      links,
      { term, existingSlots: [] },
    );
    expect(result.items.map((item) => [item.flags.map((flag) => flag.code), item.acceptable, item.pending])).toEqual([
      [["missing_field"], false, true],
      [["invalid_time"], false, true],
    ]);
    expect(result.canConfirm).toBe(false);
  });

  it("marks a conflict between two slots read and with a saved one, saying which", () => {
    const { items, links } = schedule([{}, { startTime: "09:00", endTime: "11:00" }, { weekday: 3 }]);
    const result = reviewSchedule(items, links, { term, existingSlots: [existing] });
    expect(result.items[0].flags[0].message).toBe(
      "Conflita com outro horário lido neste arquivo (item 2): segunda, 09:00–11:00, o semestre inteiro.",
    );
    expect(result.items[2].flags[0].message).toBe(
      "Conflita com um horário já cadastrado: quarta, 08:00–10:00, o semestre inteiro.",
    );
    expect(result.pendingCount).toBe(3);
  });

  it("frees a conflict when the other slot is left out or the slot is corrected", () => {
    const { items, links } = schedule([{}, { startTime: "09:00", endTime: "11:00" }]);
    const leftOut = reviewSchedule([items[0], { ...items[1], included: false }], links, { term, existingSlots: [] });
    expect(leftOut.items[0].flags).toEqual([]);
    expect(leftOut.canConfirm).toBe(true);

    const moved = correctSlot(items[1], { weekday: "2", startTime: "09:00", endTime: "11:00", location: " Sala 3 " });
    const result = reviewSchedule([items[0], moved], links, { term, existingSlots: [] });
    expect(result.canConfirm).toBe(true);
    expect(result.items[1]).toMatchObject({ weekday: 2, location: "Sala 3" });
  });

  it("proposes a new course without [!], and linking it to an existing one brings its conflicts", () => {
    const { draft, items, links } = schedule([{ courseName: "Física", professor: "Rui" }]);
    expect(draft.newCourses).toEqual([{ name: "Física", nameKey: "fisica", professor: "Rui" }]);
    expect(links).toEqual({ fisica: CREATE_COURSE });
    expect(reviewSchedule(items, links, { term, existingSlots: [] }).items[0].flags).toEqual([]);

    const calcSlot = { ...existing, weekday: 1 };
    const linked = reviewSchedule(items, { fisica: CALC }, { term, existingSlots: [calcSlot] });
    expect(linked.items[0].courseKey).toBe(CALC);
    expect(linked.items[0].flags.map((flag) => flag.code)).toEqual(["conflict"]);
  });

  it("sends only the included slots, with the course choice", () => {
    const { items } = schedule([{ courseName: "Física" }, { weekday: 2, location: "Lab 3" }]);
    const result = reviewSchedule(items, { fisica: ALGO }, { term, existingSlots: [] });
    expect(scheduleConfirmation(result, { fisica: ALGO })).toEqual({
      links: { fisica: ALGO },
      items: [
        { courseId: null, newCourse: "fisica", weekday: 1, startTime: "08:00", endTime: "10:00", location: "" },
        { courseId: CALC, newCourse: null, weekday: 2, startTime: "08:00", endTime: "10:00", location: "Lab 3" },
      ],
    });
  });
});

describe("reviewWorkload", () => {
  const unread = { text: "4 créditos", page: 1, flags: [{ code: "workload_unrecognized" as const, message: "?" }], value: "", accepted: false };
  const read = { text: "60 h", page: 1, flags: [], value: "60", accepted: false };

  it("blocks an unrecognized text until hours are typed or it is accepted empty", () => {
    expect(reviewWorkload(unread, null).pending).toBe(true);
    expect(reviewWorkload({ ...unread, accepted: true }, null).pending).toBe(false);
    expect(reviewWorkload({ ...unread, value: "60" }, null)).toEqual({ flags: [], error: null, pending: false, kept: null });
  });

  it.each(["60,5", "0", "-1", "sessenta", "2001"])("blocks %j, which is not whole hours", (value) => {
    expect(reviewWorkload({ ...read, value }, null)).toMatchObject({ pending: true, error: expect.stringContaining("número inteiro") });
  });

  it("never blocks when the course already has a workload, and says when it differs", () => {
    expect(reviewWorkload(read, 45)).toMatchObject({ pending: false, kept: { hours: 45, differs: true } });
    expect(reviewWorkload(read, 60).kept).toEqual({ hours: 60, differs: false });
    expect(reviewWorkload(unread, 60)).toMatchObject({ pending: false, kept: { differs: true } });
    expect(reviewWorkload({ ...unread, text: null, flags: [] }, 60).kept?.differs).toBe(false);
  });

  it("opens a draft saved before the workload existed as an empty field", () => {
    const old = buildSyllabusDraft(
      { courseName: null, professor: null, workloadText: "60 h", workloadPage: 2, assessments: [], gradingRule: null, absenceLimit: null },
      { term, courses, materialCourseId: null },
    );
    expect(workloadReviewState(old)).toEqual({ text: "60 h", page: 2, flags: [], value: "60", accepted: false });
    expect(workloadReviewState({ ...old, workload: undefined })).toEqual({ text: null, page: null, flags: [], value: "", accepted: false });
  });
});

describe("readingDraft", () => {
  it("opens a draft of this version and of the same flow, and nothing else", () => {
    const draft = buildSyllabusDraft(
      { courseName: null, professor: null, workloadText: null, workloadPage: null, assessments: [], gradingRule: null, absenceLimit: null },
      { term, courses, materialCourseId: null },
    );
    expect(readingDraft("syllabus", draft)).toBe(draft);
    expect(readingDraft("schedule", draft)).toBeNull();
    expect(readingDraft("syllabus", { ...draft, schemaVersion: 99 })).toBeNull();
    expect(readingDraft("syllabus", null)).toBeNull();
    expect(readingDraft("syllabus", "texto")).toBeNull();
  });
});
