import { describe, expect, it } from "vitest";
import {
  CREATE_COURSE,
  type ExistingAssessment,
  type Resolution,
  appliedChanges,
  assessmentCorrectionErrors,
  assessmentFormValues,
  clearResolutions,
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
  withoutMissingCourses,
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
      rule: null,
      contradictions: [],
    },
    { term, courses, materialCourseId: CALC },
  );
  return syllabusReviewItems(draft);
}

const review = (items: ReturnType<typeof syllabus>, existing: ExistingAssessment[] = [], courseId: string | null = CALC, workloadHours: number | null = null) =>
  reviewSyllabus(items, { term, courseId, existing, savesCourseData: workloadHours !== null });

const has = (fields: Partial<ExistingAssessment> = {}): ExistingAssessment => ({
  id: "e1",
  name: "P1",
  kind: "exam",
  date: "2026-10-02",
  weight: 0.3,
  hasGrade: false,
  role: "regular",
  ...fields,
});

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
        { name: "P1", kind: "exam", date: "2026-10-02", weight: "30", page: 2, resolution: null },
        { name: "P2", kind: "exam", date: "2026-11-06", weight: "70", page: 2, resolution: null },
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
  });

  it("blocks two equal names in the reading, also when the course has that name", () => {
    const items = syllabus([{}, { name: "p1 ", weightText: "70%" }, { name: "P2", weightText: "70%" }]);
    const result = review(items, [has(), has({ id: "e2", name: "p2", date: null })]);
    expect(result.items.map((item) => item.flags.map((flag) => flag.code))).toEqual([
      ["duplicate_name"],
      ["duplicate_name"],
      [],
    ]);
    // Equal to the course's, and still blocked: the reading has two of them.
    expect(result.items[0].match.type).toBe("same");
    expect(result.items[0].pending).toBe(true);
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

  describe("an assessment the course already has", () => {
    const one = (fields: Record<string, unknown>, existing: ExistingAssessment, resolution: Resolution | null = null) => {
      const [item] = syllabus([fields]);
      const result = review([{ ...item, resolution }], [existing]);
      return { result, item: result.items[0], sent: syllabusConfirmation(result, CALC, "").items };
    };

    it("is new when no name matches", () => {
      const { item, result } = one({ name: "P2" }, has());
      expect(item.match).toEqual({ type: "new" });
      expect(result.totals).toEqual({ existing: 0, same: 0, new: 1 });
    });

    it("equal: not pending, not counted, not sent", () => {
      const { item, result, sent } = one({}, has());
      expect(item.match).toEqual({ type: "same", existingId: "e1" });
      expect([item.pending, result.includedCount, result.canConfirm, sent]).toEqual([false, 0, false, []]);
      expect(result.totals).toEqual({ existing: 0, same: 1, new: 0 });
    });

    it("equal, but with a workload to save: may be confirmed, with no items", () => {
      const result = review(syllabus([{}]), [has()], CALC, 60);
      expect([result.includedCount, result.canConfirm]).toEqual([0, true]);
      expect(syllabusConfirmation(result, CALC, "60")).toEqual({ courseId: CALC, workload: "60", items: [] });
      // Still needs a course, and nothing pending.
      expect(review(syllabus([{}]), [], null, 60).canConfirm).toBe(false);
      expect(review(syllabus([{ dateText: "09/10" }]), [has()], CALC, 60).canConfirm).toBe(false);
    });

    it("links by name_key: case, accents and spaces do not matter", () => {
      expect(one({ name: " PROVA  UNICA" }, has({ name: "Prova Única" })).item.match.type).toBe("same");
    });

    it("fills an empty date or weight without any [!]", () => {
      const date = one({}, has({ date: null }));
      expect(date.item.match).toEqual({
        type: "fill",
        existingId: "e1",
        changes: [{ field: "date", from: null, to: "2026-10-02", kind: "fill" }],
        weightChangesGrade: false,
      });
      expect([date.item.flags, date.item.pending, date.result.canConfirm]).toEqual([[], false, true]);
      expect(one({}, has({ weight: null })).item.match).toMatchObject({
        type: "fill",
        changes: [{ field: "weight", from: null, to: 0.3, kind: "fill" }],
      });
    });

    it.each([
      ["date", { dateText: "09/10" }, { from: "2026-10-02", to: "2026-10-09" }],
      ["weight", { weightText: "40%" }, { from: 0.3, to: 0.4 }],
      ["kind", { kind: "assignment" }, { from: "exam", to: "assignment" }],
    ])("a different %s blocks until the student chooses", (field, fields, values) => {
      const open = one(fields, has());
      expect(open.item.match).toMatchObject({ type: "conflict", changes: [{ field, ...values, kind: "differs" }] });
      expect([open.item.flags, open.item.pending, open.result.canConfirm]).toEqual([[], true, false]);
      for (const resolution of ["keep", "plan"] as const) {
        const chosen = one(fields, has(), resolution);
        expect([chosen.item.pending, chosen.result.canConfirm]).toEqual([false, true]);
        expect(chosen.sent).toEqual([expect.objectContaining({ name: "P1", resolution })]);
      }
    });

    it("ignores what the plan does not bring, without asking to accept it empty", () => {
      const { item } = one({ dateText: null, weightText: null }, has());
      expect(item.match.type).toBe("same");
      expect([item.flags, item.pending]).toEqual([[], false]);
      expect(one({ dateText: null, weightText: "40%" }, has()).item.match).toMatchObject({ changes: [{ field: "weight" }] });
    });

    it("keeps the other marks of what was read from the plan", () => {
      const outside = one({ dateText: "02/10/2025" }, has(), "keep");
      expect(outside.item.flags.map((flag) => flag.code)).toEqual(["date_outside_term"]);
      expect(outside.item.pending).toBe(true);
      const noKind = one({ kind: null }, has({ date: null }));
      expect(noKind.item.flags.map((flag) => flag.code)).toEqual(["kind_missing"]);
      expect(noKind.item.pending).toBe(true);
    });

    it("'keep' leaves what differs and still fills what is empty", () => {
      const { item } = one({ weightText: "40%" }, has({ date: null }), "keep");
      if (item.match.type !== "conflict") throw new Error("expected a conflict");
      expect(appliedChanges(item.match.changes, "keep").map((change) => change.field)).toEqual(["date"]);
      expect(appliedChanges(item.match.changes, "plan").map((change) => change.field)).toEqual(["date", "weight"]);
    });

    it("says when the weight of an assessment with a grade changes", () => {
      const graded = has({ hasGrade: true });
      const changes = (fields: Record<string, unknown>, existing: ExistingAssessment, resolution: Resolution | null = null) =>
        one(fields, existing, resolution).item.match;
      expect(changes({ weightText: "40%" }, graded)).toMatchObject({ weightChangesGrade: true });
      expect(changes({ weightText: "40%" }, graded, "plan")).toMatchObject({ weightChangesGrade: true });
      expect(changes({ weightText: "40%" }, graded, "keep")).toMatchObject({ weightChangesGrade: false });
      expect(changes({}, has({ hasGrade: true, weight: null }))).toMatchObject({ weightChangesGrade: true });
      expect(changes({ dateText: "09/10" }, graded)).toMatchObject({ weightChangesGrade: false });
      expect(changes({ weightText: "40%" }, has())).toMatchObject({ weightChangesGrade: false });
    });

    it("another course recalculates everything, and the choices are cleared", () => {
      const items = syllabus([{ dateText: "09/10" }]).map((item) => ({ ...item, resolution: "plan" as const }));
      expect(review(items, [has()]).items[0].match.type).toBe("conflict");
      const [cleared] = clearResolutions(items);
      expect(cleared.resolution).toBeNull();
      expect(review([cleared], [], ALGO).items[0].match.type).toBe("new");
      expect(review([cleared], [has()]).pendingCount).toBe(1);
    });

    it("a correction asks for the choice again, about the corrected value", () => {
      const [item] = syllabus([{ dateText: "09/10" }]);
      const corrected = correctAssessment({ ...item, resolution: "plan" }, { name: "P1", kind: "exam", date: "2026-10-16", weight: "30" });
      expect(corrected.resolution).toBeNull();
      const back = correctAssessment(item, { name: "P1", kind: "exam", date: "2026-10-02", weight: "30" });
      expect(review([back], [has()]).items[0].match.type).toBe("same");
    });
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
    expect(reviewWorkload({ ...unread, value: "60" }, null)).toEqual({ flags: [], error: null, pending: false, kept: null, toSave: 60 });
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

  it("has hours to save only when they are valid and the course has none", () => {
    expect(reviewWorkload(read, null).toSave).toBe(60);
    expect(reviewWorkload(read, 45).toSave).toBeNull();
    expect(reviewWorkload({ ...read, value: "" }, null).toSave).toBeNull();
    expect(reviewWorkload({ ...read, value: "60,5" }, null).toSave).toBeNull();
  });

  it("opens a draft saved before the workload existed as an empty field", () => {
    const old = buildSyllabusDraft(
      { courseName: null, professor: null, workloadText: "60 h", workloadPage: 2, assessments: [], gradingRule: null, absenceLimit: null, rule: null, contradictions: [] },
      { term, courses, materialCourseId: null },
    );
    expect(workloadReviewState(old)).toEqual({ text: "60 h", page: 2, flags: [], value: "60", accepted: false });
    expect(workloadReviewState({ ...old, workload: undefined })).toEqual({ text: null, page: null, flags: [], value: "", accepted: false });
  });
});

describe("readingDraft", () => {
  it("opens a draft of this version and of the same flow, and nothing else", () => {
    const draft = buildSyllabusDraft(
      { courseName: null, professor: null, workloadText: null, workloadPage: null, assessments: [], gradingRule: null, absenceLimit: null, rule: null, contradictions: [] },
      { term, courses, materialCourseId: null },
    );
    expect(readingDraft("syllabus", draft)).toBe(draft);
    expect(readingDraft("schedule", draft)).toBeNull();
    expect(readingDraft("syllabus", { ...draft, schemaVersion: 99 })).toBeNull();
    expect(readingDraft("syllabus", null)).toBeNull();
    expect(readingDraft("syllabus", "texto")).toBeNull();
  });
});

describe("withoutMissingCourses", () => {
  it("proposes again, once, a course deleted after the schedule was read", () => {
    const { draft } = schedule([{}, { weekday: 3, professor: "Ana" }, { courseName: "Algoritmos" }, { courseName: "Física" }]);
    const now = withoutMissingCourses(draft, new Set([ALGO]));
    expect(now.slots.map((s) => s.courseId)).toEqual([null, null, ALGO, null]);
    expect(now.newCourses).toEqual([
      { name: "Física", nameKey: "fisica", professor: null },
      { name: "Cálculo I", nameKey: "calculo i", professor: "Ana" },
    ]);
    expect(withoutMissingCourses(draft, new Set([ALGO, CALC]))).toBe(draft);
  });

  it("leaves the plan without a course", () => {
    const draft = { flow: "syllabus", courseId: CALC, courseFlags: [{ code: "course_mismatch", message: "x" }] } as never;
    expect(withoutMissingCourses(draft, new Set([ALGO]))).toMatchObject({ courseId: null, courseFlags: [] });
    expect(withoutMissingCourses(draft, new Set([CALC]))).toBe(draft);
  });
});
