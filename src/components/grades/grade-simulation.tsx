"use client";

import { useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ClipboardCheck, FlaskConical, X } from "lucide-react";
import { Calculation, GradesSummary } from "@/components/grades/grades-summary";
import { GradesTable } from "@/components/grades/grades-table";
import { SectionTitle } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AttendanceInput } from "@/domain/grading/compute-grades";
import { type GradesSummary as Summary, type ViewAssessment, buildGradesView } from "@/domain/grading/grades-view";
import type { GradingRule } from "@/domain/grading/rule";
import { type Simulation, applySimulation, simulationVerdict, startSimulation } from "@/domain/grading/simulation";

// "Simular nota" (docs/especificacao.md, section 7.6): the student tries the grades they
// do not have yet. Everything stays in this component and goes away on
// leaving; no Server Function is reachable from the simulation.
export function GradeSimulation({
  summary,
  rule,
  assessments,
  isDefaultRule,
  attendance,
  weightsText,
  ruleSource,
  children,
}: {
  summary: Summary | null; // of the real grades
  rule: GradingRule | null;
  assessments: ViewAssessment[];
  isDefaultRule: boolean;
  attendance: AttendanceInput;
  weightsText?: string;
  ruleSource: React.ReactNode; // without "Editar regra"
  children: React.ReactNode; // the real list
}) {
  const [simulating, setSimulating] = useState(false);
  const openButton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const simulation = useMemo(
    () => startSimulation({ rule, assessments, isDefaultRule }),
    [rule, assessments, isDefaultRule],
  );
  const active = simulating && rule !== null && simulation.fields.length > 0;

  // flushSync: the element that receives the focus must be on the page first.
  function enter() {
    flushSync(() => setSimulating(true));
    panel.current?.querySelector("input")?.focus();
  }
  function leave() {
    flushSync(() => setSimulating(false));
    openButton.current?.focus();
  }

  return (
    <>
      {/* Hidden, not removed: a grade still being saved, or refused, keeps its message. */}
      <div className="contents" hidden={active}>
        <GradesSummary
          summary={summary}
          action={
            simulation.fields.length > 0 && (
              <Button ref={openButton} variant="outline" className="justify-self-start" onClick={enter}>
                <FlaskConical aria-hidden />
                Simular nota
              </Button>
            )
          }
        />
        {children}
      </div>
      {active && (
        <div ref={panel} className="contents">
          <SimulationPanel
            simulation={simulation}
            rule={rule}
            isDefaultRule={isDefaultRule}
            attendance={attendance}
            weightsText={weightsText}
            ruleSource={ruleSource}
            onLeave={leave}
          />
        </div>
      )}
    </>
  );
}

function SimulationPanel({
  simulation,
  rule,
  isDefaultRule,
  attendance,
  weightsText,
  ruleSource,
  onLeave,
}: {
  simulation: Simulation;
  rule: GradingRule;
  isDefaultRule: boolean;
  attendance: AttendanceInput;
  weightsText?: string;
  ruleSource: React.ReactNode;
  onLeave: () => void;
}) {
  const [typed, setTyped] = useState<Record<string, string>>({});
  const { assessments, errors } = applySimulation(simulation, typed);
  const view = buildGradesView(rule, assessments, isDefaultRule, attendance);
  return (
    <>
      <SimulationSummary summary={view.summary!} onLeave={onLeave} />
      <section aria-labelledby="simulated-assessments" className="grid gap-4">
        <SectionTitle
          icon={<ClipboardCheck />}
          description={["As notas que você já tem não mudam aqui.", weightsText].filter(Boolean).join(" ")}
        >
          <span id="simulated-assessments">Avaliações</span>
        </SectionTitle>
        <GradesTable
          groups={view.groups}
          simulation={{
            fields: new Map(simulation.fields.map((field) => [field.id, field])),
            typed,
            errors,
            onType: (id, text) => setTyped((before) => ({ ...before, [id]: text })),
          }}
        />
        {ruleSource}
      </section>
    </>
  );
}

// Never green, not even when it passes: green is only for a real result.
function SimulationSummary({ summary, onLeave }: { summary: Summary; onLeave: () => void }) {
  const verdict = simulationVerdict(summary);
  return (
    <section
      aria-label="Resultado da simulação"
      className="grid gap-5 rounded-[20px] border-2 border-dashed border-link bg-link-soft p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Badge variant="outline" className="border-link bg-background text-link">
          <FlaskConical aria-hidden />
          Simulação: nada é salvo
        </Badge>
        <Button variant="outline" onClick={onLeave}>
          <X aria-hidden />
          Sair da simulação
        </Button>
      </div>
      <div className="grid gap-5 lg:grid-cols-12">
        <div aria-live="polite" aria-atomic="true" className="grid content-start gap-1 lg:col-span-5">
          <p className="text-[15px] font-semibold">{summary.complete ? "Média final nesta simulação" : "Média parcial nesta simulação"}</p>
          {summary.averageText === null ? (
            <p className="font-display text-2xl font-extrabold">Ainda sem notas</p>
          ) : (
            <>
              <p className="font-display text-[56px] leading-none font-extrabold tracking-tight tabular-nums">{summary.averageText}</p>
              <p className="mt-1.5 text-[15px] tabular-nums">{summary.pointsText}</p>
            </>
          )}
          {verdict && <p className="mt-1.5 font-display text-lg font-extrabold">{verdict}</p>}
        </div>
        <div className="grid content-start gap-3 lg:col-span-7">
          {summary.explanation && <p className="text-[15px] break-words">{summary.explanation}</p>}
          {summary.neededText && <p className="text-[15px] font-semibold">{summary.neededText}</p>}
          <Calculation lines={summary.calculation} className="bg-background" />
        </div>
      </div>
    </section>
  );
}
