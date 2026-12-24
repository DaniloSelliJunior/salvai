import { createHash } from "node:crypto";
import path from "node:path";
import { and, eq, lt } from "drizzle-orm";
import type { SyllabusResponse } from "../../src/ai/syllabus";
import { type PdfLine, textPdf } from "../../src/ai/synthetic-files";
import { createAiJob } from "../../src/db/ai-jobs";
import { setLessonMark } from "../../src/db/attendance";
import { addHolidays, createAssessment, createScheduleSlot } from "../../src/db/calendar";
import { saveAttendanceSettings, setGrade } from "../../src/db/grades";
import { databaseFile, openDatabase } from "../../src/db/open";
import { aiJobs, assessments, lessons, materials } from "../../src/db/schema";
import { createCourse, createTerm } from "../../src/db/terms";
import { acceptAiPrivacy, ensureSingleUser } from "../../src/db/users";
import type { AttendanceMark } from "../../src/db/attendance";
import { brazilianHolidaysBetween } from "../../src/domain/br-holidays";
import { buildSyllabusDraft } from "../../src/domain/syllabus-draft";
import { confirmReading } from "../../src/services/confirm-reading";
import { LocalFileStorage } from "../../src/storage/local-file-storage";

// The term of the prints: invented, but written by the same functions as the
// app, so what the images show is what the app would show. No AI: the two
// plans are the answers below, through the same draft and confirmation.

export const TODAY = "2026-10-14"; // a Wednesday, after the holiday of 12/10
const TERM = { name: "2026/2", startDate: "2026-08-03", endDate: "2026-12-18" };

const part = (name: string, weightText: string, items: string[], extra: object = {}) => ({
  name,
  weightText,
  minimumText: null,
  aggregationText: items.length > 1 ? ("simple" as const) : null,
  dropLowestText: null,
  items: items.map((item) => ({ name: item, weightText: null })),
  ...extra,
});
const read = (name: string, kind: "exam" | "assignment", dateText: string, weightText: string | null, page = 2) => ({
  name,
  kind,
  dateText,
  weightText,
  page,
});

type Plan = { response: SyllabusResponse; pdf: PdfLine[][] };

const ALGORITHMS_RULE =
  "Média final = 0,25 × P1 + 0,35 × P2 + 0,20 × Projeto + 0,20 × Listas. A menor nota das listas é descartada. " +
  "Nota mínima de 4,0 na P2. A prova substitutiva entra no lugar da menor nota de prova. Notas de 0 a 10; aprovação com média 6,0.";

const ALGORITHMS: Plan = {
  response: {
    courseName: "Algoritmos e Programação",
    professor: "Profa. Helena",
    workloadText: "60 h",
    workloadPage: 1,
    assessments: [
      read("P1", "exam", "16/09/2026", "25%"),
      read("P2", "exam", "25/11/2026", "35%"),
      read("Projeto", "assignment", "04/12/2026", "20%"),
      read("Lista 1", "assignment", "28/08/2026", "5%"),
      read("Lista 2", "assignment", "25/09/2026", "5%"),
      read("Lista 3", "assignment", "16/10/2026", "5%"),
      read("Lista 4", "assignment", "13/11/2026", "5%"),
      read("Prova substitutiva", "exam", "09/12/2026", null),
    ],
    gradingRule: { text: ALGORITHMS_RULE, page: 1 },
    rule: null,
    contradictions: [],
    absenceLimit: { text: "Frequência mínima de 75%.", page: 1 },
  },
  pdf: [[{ bold: "Plano de ensino: Algoritmos e Programação" }, "Dados inventados."], ["Cronograma"]],
};

// The rule of ALGORITHMS_RULE, as the editor saves it. "new:N" is the Nth
// assessment above.
const ALGORITHMS_SAVED = {
  rule: {
    version: 1,
    scale: 10,
    passingGrade: 6,
    components: [
      { id: "p1", name: "P1", weight: 0.25 },
      { id: "p2", name: "P2", weight: 0.35, minimumGrade: 4 },
      { id: "projeto", name: "Projeto", weight: 0.2 },
      {
        id: "listas",
        name: "Listas",
        weight: 0.2,
        aggregation: "average",
        dropLowest: 1,
        items: [1, 2, 3, 4].map((n) => ({ id: `l${n}`, name: `Lista ${n}` })),
      },
    ],
    substituteExam: { mode: "replaces_lowest", componentIds: ["p1", "p2"], requiresDocument: false, onlyIfHigher: true },
    customFormula: null,
  },
  links: {
    leafLinks: { p1: "new:0", p2: "new:1", projeto: "new:2", l1: "new:3", l2: "new:4", l3: "new:5", l4: "new:6" },
    substituteAssessmentId: "new:7",
    complementaryAssessmentId: null,
  },
  replaces: false,
};

const DATABASES: Plan = {
  response: {
    courseName: "Banco de Dados",
    professor: "Prof. Ivo",
    workloadText: "60 horas",
    workloadPage: 1,
    assessments: [
      read("P1", "exam", "20/10/2026", null),
      read("P2", "exam", "01/12/2026", null),
      read("T1", "assignment", "06/11/2026", null),
      read("T2", "assignment", "11/12/2026", null),
    ],
    gradingRule: {
      text: "MF = 0,75 × MP + 0,25 × MT, em que MP é a média aritmética das provas e MT, a dos trabalhos. Notas de 0 a 10. Aprovação: MF maior ou igual a 6,0.",
      page: 1,
    },
    rule: {
      scaleText: "0 a 10",
      passingText: "6,0",
      components: [part("MP", "0,75", ["P1", "P2"]), part("MT", "0,25", ["T1", "T2"])],
      substitute: null,
      recovery: null,
      unsupportedReason: null,
      notes: null,
    },
    contradictions: [],
    absenceLimit: { text: "Frequência mínima de 75%.", page: 1 },
  },
  pdf: [
    [
      { bold: "PLANO DE ENSINO" },
      "",
      { bold: "Disciplina: Banco de Dados" },
      "Professor: Prof. Ivo",
      "Carga horária: 60 horas",
      "Semestre: 2026/2",
      "",
      { bold: "1. Ementa" },
      "Modelo relacional, modelagem de dados, SQL,",
      "normalização, transações e índices.",
      "",
      { bold: "2. Avaliação" },
      "MF = 0,75 × MP + 0,25 × MT, em que MP é a média",
      "aritmética das provas e MT, a dos trabalhos.",
      "Notas de 0 a 10.",
      "Aprovação: MF maior ou igual a 6,0.",
      "Frequência mínima de 75%.",
      "",
      { bold: "3. Cronograma" },
      "Na página 2.",
      "",
      "Documento de exemplo, com dados inventados.",
    ],
    [
      { bold: "3. Cronograma" },
      "",
      "20/10/2026   P1",
      "06/11/2026   T1: modelagem de um banco",
      "01/12/2026   P2",
      "11/12/2026   T2: consultas e índices",
    ],
  ],
};

function must<T extends { ok: boolean }>(result: T): Extract<T, { ok: true }> {
  if (!result.ok) throw new Error(`Dado inventado recusado: ${JSON.stringify(result)}`);
  return result as Extract<T, { ok: true }>;
}

export async function fillTerm(folder: string) {
  const db = openDatabase(databaseFile(folder));
  const storage = await LocalFileStorage.open(path.join(folder, "files"));
  const userId = ensureSingleUser(db).id;
  acceptAiPrivacy(db, userId, new Date(`${TERM.startDate}T12:00:00-03:00`));

  const term = must(createTerm(db, userId, TERM)).value;
  addHolidays(
    db,
    term.id,
    brazilianHolidaysBetween(TERM.startDate, TERM.endDate).filter((holiday) => !holiday.optional),
  );

  const slot = (weekday: number, startTime: string, endTime: string, location: string) => ({ weekday, startTime, endTime, location });
  const course = (name: string, professor: string | null, slots: ReturnType<typeof slot>[]) => {
    const created = must(createCourse(db, term.id, { name, professor })).value;
    for (const values of slots) must(createScheduleSlot(db, created, { ...values, validFrom: null, validUntil: null }));
    return created;
  };
  const calculus = course("Cálculo Diferencial", "Profa. Lia", [slot(1, "08:00", "10:00", "Sala 12"), slot(3, "08:00", "10:00", "Sala 12")]);
  const algorithms = course("Algoritmos e Programação", null, [slot(3, "10:00", "12:00", "Lab 3"), slot(5, "10:00", "12:00", "Lab 3")]);
  const algebra = course("Álgebra Linear", "Prof. Caio", [slot(2, "08:00", "10:00", "Sala 7"), slot(4, "08:00", "10:00", "Sala 7")]);
  const physics = course("Física Experimental", "Profa. Nina", [slot(4, "14:00", "18:00", "Lab 1")]);
  const databases = course("Banco de Dados", null, [slot(2, "10:00", "12:00", "Lab 2"), slot(5, "08:00", "10:00", "Sala 9")]);

  async function file(target: { id: string }, name: string, pages: PdfLine[][], day: string) {
    const bytes = textPdf(pages);
    const row = db
      .insert(materials)
      .values({
        termId: term.id,
        courseId: target.id,
        originalName: name,
        mimeType: "application/pdf",
        sizeBytes: bytes.length,
        sha256: createHash("sha256").update(bytes).digest("hex"),
        uploadedAt: new Date(`${day}T19:30:00-03:00`),
      })
      .returning()
      .get();
    await storage.save(row.id, bytes);
    return row;
  }
  async function reading(target: { id: string; name: string }, plan: Plan, fileName: string, day: string) {
    const material = await file(target, fileName, plan.pdf, day);
    const draft = buildSyllabusDraft(plan.response, { term, courses: [target], materialCourseId: target.id });
    const job = createAiJob(db, material.id, "syllabus");
    db.update(aiJobs).set({ status: "awaiting_review", draft }).where(eq(aiJobs.id, job.id)).run();
    return job.id;
  }

  // Algoritmos: a plan already read and confirmed.
  const algorithmsReading = await reading(algorithms, ALGORITHMS, "plano-algoritmos.pdf", "2026-08-05");
  const iso = (text: string) => text.split("/").reverse().join("-");
  must(
    confirmReading(db, userId, algorithmsReading, {
      courseId: algorithms.id,
      professor: { value: "Profa. Helena", resolution: null },
      minimumAttendance: { value: "75", resolution: null },
      workload: "60",
      items: ALGORITHMS.response.assessments.map((item) => ({
        name: item.name,
        kind: item.kind,
        date: iso(item.dateText!),
        weight: item.weightText?.replace("%", "") ?? "",
        page: item.page,
        resolution: null,
      })),
      rule: ALGORITHMS_SAVED,
    }),
  );
  await file(algorithms, "lista-03.pdf", [["Lista 3"]], "2026-10-02");
  await file(algorithms, "aula-09-recursao.pdf", [["Recursão"]], "2026-10-07");

  // The others, by hand.
  const byHand = (target: typeof calculus, rows: [string, "exam" | "assignment", string, number][]) => {
    for (const [name, kind, date, weight] of rows) must(createAssessment(db, target, { name, kind, date, weight }));
  };
  byHand(calculus, [
    ["P1", "exam", "2026-09-14", 0.4],
    ["P2", "exam", "2026-11-09", 0.4],
    ["Exercícios", "assignment", "2026-12-07", 0.2],
  ]);
  byHand(algebra, [
    ["P1", "exam", "2026-10-15", 0.5],
    ["P2", "exam", "2026-12-03", 0.5],
  ]);
  byHand(physics, [
    ["Relatório 1", "assignment", "2026-10-01", 0.3],
    ["Relatório 2", "assignment", "2026-11-05", 0.3],
    ["Prova prática", "exam", "2026-12-10", 0.4],
  ]);
  for (const target of [calculus, algebra, physics])
    must(saveAttendanceSettings(db, userId, target.id, { workloadHours: 60, minimumAttendance: 0.75 }));
  await file(calculus, "lista-limites.pdf", [["Limites"]], "2026-09-02");
  await file(physics, "roteiro-02.pdf", [["Roteiro"]], "2026-09-24");

  const grade = (target: { id: string }, name: string, text: string) => {
    const row = db
      .select({ id: assessments.id })
      .from(assessments)
      .where(and(eq(assessments.courseId, target.id), eq(assessments.name, name)))
      .get();
    must(setGrade(db, userId, row!.id, text));
  };
  grade(algorithms, "P1", "6,5");
  grade(algorithms, "Lista 1", "8,0");
  grade(algorithms, "Lista 2", "5,5");
  grade(calculus, "P1", "7,5");
  grade(physics, "Relatório 1", "8,5");

  // Every lesson before today was attended, but for these; the last two of
  // Algoritmos are still to mark.
  const special: Record<string, Record<string, [AttendanceMark, number | null] | null>> = {
    [algorithms.id]: {
      "2026-08-14": ["absent", null],
      "2026-08-26": ["no_class", null],
      "2026-09-23": ["partial", 1],
      "2026-09-30": ["absent", null],
      "2026-10-07": null,
      "2026-10-09": null,
    },
    [calculus.id]: { "2026-08-19": ["absent", null] },
  };
  for (const lesson of db.select().from(lessons).where(lt(lessons.date, TODAY)).all()) {
    const exception = special[lesson.courseId]?.[lesson.date];
    if (exception === null) continue;
    const [mark, absenceHours] = exception ?? ["attended", null];
    must(setLessonMark(db, userId, lesson.id, { mark, absenceHours, today: TODAY }));
  }

  // Banco de Dados: a plan read, waiting for the review.
  const databasesReading = await reading(databases, DATABASES, "plano-banco-de-dados.pdf", "2026-10-13");
  db.$client.close();
  return {
    calendar: `/terms/${term.id}/calendar`,
    course: `/terms/${term.id}/courses/${algorithms.id}`,
    review: `/terms/${term.id}/readings/${databasesReading}`,
  };
}
