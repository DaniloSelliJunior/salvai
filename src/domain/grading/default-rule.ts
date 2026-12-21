import { type GradingRule, gradingRuleSchema } from "./rule";

// The rule of a course that has none saved yet: every assessment with a
// weight is a component, on a scale of 10, passing with 6, without minimums
// or a substitute exam. Built in memory, never saved; the screen says it is
// not the rule of the plan. The component id is the assessment's own id.
//
// An assessment without a weight stays out (the app never invents a weight).
// Null when none has a weight: there is nothing to average.
export function defaultGradingRule(
  assessments: readonly { id: string; name: string; weight: number | null }[],
): GradingRule | null {
  const components = assessments.flatMap(({ id, name, weight }) => (weight === null ? [] : [{ id, name, weight }]));
  if (components.length === 0) return null;
  // Not the schema's limit of components: a long list of small tasks is fine.
  const [first, ...rest] = components;
  const base = gradingRuleSchema.parse({ version: 1, scale: 10, passingGrade: 6, components: [first] });
  return { ...base, components: [first, ...rest].map((component) => ({ ...component, aggregation: "average" as const })) };
}
