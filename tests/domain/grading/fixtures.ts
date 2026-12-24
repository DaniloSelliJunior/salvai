import type { Grades } from "@/domain/grading/compute-grades";
import { gradingRuleSchema } from "@/domain/grading/rule";

export const grades = (byId: Record<string, number | null>): Grades => ({
  byId: Object.fromEntries(Object.entries(byId).map(([id, grade]) => [id, { grade }])),
});

// Attendance with the 75% minimum of ES1.
export const with75 = (attended: number | null) => ({ attended, minimum: 0.75 });

// The shape of the ES1 rule in docs/especificacao.md, section 9. The weights are examples:
// the document records the rules, not the numbers.
export const es1Rule = gradingRuleSchema.parse({
  version: 1,
  scale: 10,
  passingGrade: 6,
  components: [
    { id: "P1", name: "P1", weight: 0.3 },
    { id: "P2", name: "P2", weight: 0.3 },
    {
      id: "project",
      name: "Projeto",
      weight: 0.3,
      aggregation: "weighted",
      items: [
        { id: "S1", name: "Sprint 1", weight: 0.4 },
        { id: "S2", name: "Sprint 2", weight: 0.6 },
      ],
    },
    { id: "aps", name: "APs", weight: 0.1, dropLowest: 1, items: [{ id: "AP1" }, { id: "AP2" }, { id: "AP3" }] },
  ],
  substituteExam: { mode: "replaces_missed", componentIds: ["P1", "P2"], requiresDocument: true },
  complementary: { ifAverageBetween: [5, 6], minimumAttendance: 0.75, onPass: { setAverageTo: 6 }, onFail: "keep" },
});
