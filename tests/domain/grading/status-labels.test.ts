import { describe, expect, it } from "vitest";

import { computeGrades } from "@/domain/grading/compute-grades";
import { gradingRuleSchema } from "@/domain/grading/rule";
import { ATTENDANCE_LABELS, GRADE_STATUS_LABELS, gradeExplanation } from "@/domain/grading/status-labels";

import { grades } from "./fixtures";

const rule = (name = "P2") =>
  gradingRuleSchema.parse({
    version: 1,
    passingGrade: 6,
    components: [
      { id: "P1", name: "P1", weight: 0.4 },
      { id: "P2", name, weight: 0.6, minimumGrade: 4 },
    ],
  });
const explain = (name: string) => gradeExplanation(rule(name), { reasons: [], pendingMinimums: [{ componentId: "P2", minimum: 4 }] });

it("has the label of every situation", () => {
  expect(GRADE_STATUS_LABELS).toEqual({
    in_progress: "Em andamento",
    at_risk: "Em risco",
    passed: "Aprovado",
    failed: "Reprovado por nota",
    failed_minimum: "Reprovado por nota mínima",
    failed_attendance: "Reprovado por falta",
  });
  expect(ATTENDANCE_LABELS).toEqual({ ok: "Dentro do limite", at_limit: "No limite", exceeded: "Estourou o limite" });
});

describe("gradeExplanation", () => {
  it("says the minimum still to reach", () => {
    expect(gradeExplanation(rule(), computeGrades(rule(), grades({ P1: 8 })))).toBe("Na P2 você precisa de pelo menos 4,0.");
  });

  it("joins the reasons and the minimums in full sentences", () => {
    expect(gradeExplanation(rule(), computeGrades(rule(), { byId: {} }))).toBe(
      "Nenhuma avaliação tem nota ainda. Na P2 você precisa de pelo menos 4,0.",
    );
    expect(gradeExplanation(rule(), computeGrades(rule(), grades({ P1: 10, P2: 3.5 })))).toBe(
      "P2: nota 3,5, abaixo do mínimo de 4,0.",
    );
  });

  it("is empty when there is nothing to explain", () => {
    expect(gradeExplanation(rule(), computeGrades(rule(), grades({ P1: 8, P2: 8 })))).toBe("");
  });

  it("agrees with the name of the component, and stays neutral when it does not know", () => {
    const start = (name: string) => explain(name).replace(/ você.*/, "");
    expect(["Projeto", "APs", "Trabalhos", "Prova final", "Avaliações", "T1", "Sprint 2"].map(start)).toEqual([
      "No Projeto",
      "Nas APs",
      "Nos Trabalhos",
      "Na Prova final",
      "Nas Avaliações",
      "Em T1",
      "Na Sprint 2",
    ]);
  });
});
