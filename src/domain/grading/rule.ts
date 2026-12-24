import { z } from "zod";

// The grading rule of a course, version 1 (docs/especificacao.md, section 9). Saved as
// JSON in courses.grading_rule and always read through this schema. Weights
// and attendance are fractions (0.3 = 30%); grades are on the rule's scale.
//
// Ids: a component without items is graded itself (P1); a component with
// items (a project, a set of assignments) is graded by them, and the items
// weigh only inside it. What receives a grade, a component without items or
// an item, is a "leaf"; its id is the rule_key of the assessment.

const id = z.string().trim().min(1).max(80);
const grade = z.number().min(0);
const fraction = z.number().min(0).max(1);

const itemSchema = z.strictObject({
  id,
  name: z.string().trim().min(1).max(80).optional(), // absent: the id is shown
  weight: z.number().positive().optional(), // needed by "weighted", ignored by "average"
});

const componentSchema = z.strictObject({
  id,
  name: z.string().trim().min(1).max(80),
  weight: z.number().positive().max(1),
  minimumGrade: grade.optional(),
  items: z.array(itemSchema).min(1).max(60).optional(),
  aggregation: z.enum(["average", "weighted"]).default("average"),
  dropLowest: z.number().int().min(0).optional(),
});

const substituteSchema = z.strictObject({
  // replaces_missed: only takes the place of an exam marked as missed.
  // replaces_lowest: takes the place of the lowest grade.
  // replaces_missed_or_lowest: the missed exam, if there is one among the
  // components; otherwise the lowest grade.
  mode: z.enum(["replaces_missed", "replaces_lowest", "replaces_missed_or_lowest"]),
  componentIds: z.array(id).min(1), // leaves it may replace
  requiresDocument: z.boolean().default(false),
  onlyIfHigher: z.boolean().default(true), // the higher of the two grades counts
});

const complementarySchema = z.strictObject({
  ifAverageBetween: z.tuple([grade, grade]), // both ends included
  minimumAttendance: fraction.optional(),
  onPass: z.strictObject({ setAverageTo: grade }),
  onFail: z.literal("keep"), // the average stays as it was
});

export const gradingRuleSchema = z
  .strictObject({
    version: z.literal(1),
    scale: z.number().positive().default(10),
    passingGrade: grade,
    components: z.array(componentSchema).min(1).max(40),
    substituteExam: substituteSchema.optional(),
    complementary: complementarySchema.optional(),
    // The minimum attendance of the course is not here: its only source is
    // courses.minimum_attendance, and computeGrades() receives it.
    // Rules the form cannot express wait for a restricted parser. Never eval.
    customFormula: z.null().default(null),
  })
  .superRefine((rule, ctx) => {
    const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
    const onScale = (value: number | undefined, path: (string | number)[]) => {
      if (value !== undefined && value > rule.scale) issue(path, "A nota não pode passar da nota máxima da escala.");
    };
    onScale(rule.passingGrade, ["passingGrade"]);

    const seen = new Set<string>();
    const unique = (value: string, path: (string | number)[]) => {
      if (seen.has(value)) issue(path, `O identificador "${value}" aparece mais de uma vez na regra.`);
      seen.add(value);
    };
    rule.components.forEach((component, index) => {
      const path = ["components", index];
      unique(component.id, [...path, "id"]);
      onScale(component.minimumGrade, [...path, "minimumGrade"]);
      component.items?.forEach((item, itemIndex) => {
        unique(item.id, [...path, "items", itemIndex, "id"]);
        if (component.aggregation === "weighted" && item.weight === undefined)
          issue([...path, "items", itemIndex, "weight"], "Informe o peso de cada item do componente.");
      });
      if (component.aggregation === "weighted" && !component.items)
        issue([...path, "items"], "Informe os itens que pesam dentro do componente.");
      if (component.dropLowest && component.dropLowest >= (component.items?.length ?? 0))
        issue([...path, "dropLowest"], "O descarte precisa deixar pelo menos uma nota no componente.");
    });

    const leaves = new Set(leafIds(rule));
    rule.substituteExam?.componentIds.forEach((value, index) => {
      if (!leaves.has(value))
        issue(["substituteExam", "componentIds", index], `A substitutiva cita "${value}", que não é uma avaliação da regra.`);
    });
    if (rule.complementary) {
      const [from, to] = rule.complementary.ifAverageBetween;
      if (from > to) issue(["complementary", "ifAverageBetween"], "A faixa da recuperação está invertida.");
      onScale(to, ["complementary", "ifAverageBetween"]);
      onScale(rule.complementary.onPass.setAverageTo, ["complementary", "onPass", "setAverageTo"]);
    }
  });

// Whether courses.grading_rule holds a rule the app uses. One this version
// cannot read does not count: the average goes by the default rule.
export const isUsableRule = (saved: unknown): boolean => gradingRuleSchema.safeParse(saved).success;

export type GradingRule = z.infer<typeof gradingRuleSchema>;
export type GradingComponent = GradingRule["components"][number];

export function leafIds(rule: { components: { id: string; items?: { id: string }[] }[] }): string[] {
  return rule.components.flatMap((component) => component.items?.map((item) => item.id) ?? [component.id]);
}
