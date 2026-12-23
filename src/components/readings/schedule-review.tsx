"use client";

import { useMemo, useState } from "react";
import { BookPlus } from "lucide-react";
import { confirmReadingAction, discardReadingAction } from "@/actions/readings";
import { Field, SelectField } from "@/components/forms/field";
import { UnsavedGuard, useOpenForm } from "@/components/forms/unsaved-guard";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { TermPeriod } from "@/domain/generate-lessons";
import {
  CREATE_COURSE,
  type CourseLinks,
  type ReviewedSlot,
  type ScheduleReviewItem,
  correctSlot,
  reviewSchedule,
  scheduleConfirmation,
  slotFormValues,
} from "@/domain/reading-review";
import type { ProposedCourse } from "@/domain/schedule-draft";
import { type SlotTimes, weekdayName } from "@/domain/slot-conflict";
import { pluralize } from "@/lib/format";
import {
  ConfirmBar,
  CorrectionButtons,
  PageTag,
  type ReviewFile,
  ReviewItem,
  ReviewLayout,
  ReviewStatus,
  failureMessage,
} from "./review-parts";

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const WEEKDAY_ITEMS = [1, 2, 3, 4, 5, 6, 7].map((day) => ({ value: String(day), label: capitalize(weekdayName(day)) }));

// Review of a "Ler horário" reading: the slots read, the courses the term
// does not have yet ("disciplina nova", not a [!]) and "Confirmar N
// horários". Every schedule [!] blocks: no "Está certo assim".
export function ScheduleReview({
  jobId,
  file,
  term,
  courses,
  existingSlots,
  newCourses,
  initialItems,
  initialLinks,
}: {
  jobId: string;
  file: ReviewFile;
  term: TermPeriod;
  courses: { id: string; name: string }[];
  existingSlots: SlotTimes[];
  newCourses: ProposedCourse[];
  initialItems: ScheduleReviewItem[];
  initialLinks: CourseLinks;
}) {
  const [items, setItems] = useState(initialItems);
  const [links, setLinks] = useState(initialLinks);
  const [editing, setEditing] = useState<string | null>(null);
  const [page, setPage] = useState<number | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [itemErrors, setItemErrors] = useState<Record<string, string>>({});
  const correctionForm = useOpenForm();
  const decided = JSON.stringify([items, links]);
  const [initial] = useState(decided);

  const review = useMemo(
    () => reviewSchedule(items, links, { term, existingSlots }),
    [items, links, term, existingSlots],
  );
  const courseName = new Map(courses.map((course) => [course.id, course.name]));

  const update = (key: string, change: (item: ScheduleReviewItem) => ScheduleReviewItem) => {
    setItems((list) => list.map((item) => (item.key === key ? change(item) : item)));
    setItemErrors((errors) => {
      const rest = { ...errors };
      delete rest[key];
      return rest;
    });
  };

  // Only the proposed courses that still have a slot in the list.
  const shownNewCourses = newCourses.filter((course) => items.some((item) => item.newCourse === course.nameKey));

  const blockedReason =
    review.includedCount === 0
      ? "Inclua ao menos um horário para confirmar."
      : review.pendingCount > 0
        ? `Resolva ${pluralize(review.pendingCount, "horário marcado", "horários marcados")} com [!]: corrija, desmarque ou descarte.`
        : null;

  async function confirm() {
    const included = review.items.filter((item) => item.included);
    const result = await confirmReadingAction(jobId, scheduleConfirmation(review, links));
    setServerError(failureMessage(result));
    if (result.reason === "invalid")
      setItemErrors(
        Object.fromEntries(Object.entries(result.items).map(([index, message]) => [included[Number(index)]?.key, message])),
      );
  }

  function describe(item: ReviewedSlot) {
    const day = item.weekday === null ? "sem dia" : weekdayName(item.weekday);
    const start = item.startTime ?? (item.startText ? `“${item.startText}”` : "?");
    const end = item.endTime ?? (item.endText ? `“${item.endText}”` : "?");
    const hours = !item.startText && !item.endText ? "sem horário" : `${start}–${end}`;
    return [capitalize(day), hours, item.location].filter((part): part is string => Boolean(part));
  }

  return (
    <ReviewLayout file={file} page={page}>
      {shownNewCourses.length > 0 && (
        <section aria-labelledby="new-courses-title" className="grid grid-cols-1 gap-3">
          <h2 id="new-courses-title" className="flex items-center gap-2 text-base font-extrabold">
            <BookPlus className="size-5 text-muted-foreground" aria-hidden />
            Disciplinas que o semestre ainda não tem
          </h2>
          <ul className="grid grid-cols-1 gap-3">
            {shownNewCourses.map((course) => {
              const id = `link-${course.nameKey}`;
              const linkItems = [
                { value: CREATE_COURSE, label: "Criar disciplina nova" },
                ...courses.map((existing) => ({ value: existing.id, label: `Ligar a ${existing.name}` })),
              ];
              return (
                <li key={course.nameKey} className="grid grid-cols-1 gap-2 rounded-[18px] border-2 border-border px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold break-words">{course.name}</span>
                    {(links[course.nameKey] ?? CREATE_COURSE) === CREATE_COURSE && (
                      <Badge variant="source">disciplina nova</Badge>
                    )}
                    {course.professor && <span className="text-sm text-muted-foreground">{course.professor}</span>}
                  </div>
                  <Label htmlFor={id}>É uma que você já tem?</Label>
                  <Select
                    items={linkItems}
                    value={links[course.nameKey] ?? CREATE_COURSE}
                    onValueChange={(value) => setLinks((current) => ({ ...current, [course.nameKey]: String(value) }))}
                  >
                    <SelectTrigger id={id} className="w-full sm:max-w-md">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {linkItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <ReviewStatus pendingCount={review.pendingCount} />

      {review.items.length === 0 ? (
        <p className="rounded-[20px] border-2 border-dashed border-border-strong px-5 py-5 text-[15px] text-muted-foreground">
          Nenhum horário nesta leitura. Descarte a leitura e cadastre à mão.
        </p>
      ) : (
        <ul className="overflow-hidden rounded-[20px] border-2 border-b-[5px] border-border" aria-label="Horários lidos">
          {review.items.map((item, index) => {
            const isEditing = editing === item.key;
            const values = slotFormValues(item);
            const link = item.newCourse ? (links[item.newCourse] ?? CREATE_COURSE) : null;
            const label = `${item.courseName}, item ${index + 1}`;
            return (
              <ReviewItem
                key={item.key}
                label={label}
                included={item.included}
                onIncludedChange={(included) => update(item.key, (current) => ({ ...current, included }))}
                status={item}
                accepted={item.accepted}
                editing={isEditing}
                onEdit={() => setEditing(item.key)}
                title={item.courseId ? (courseName.get(item.courseId) ?? item.courseName) : item.courseName}
                tags={
                  <>
                    {link === CREATE_COURSE && <Badge variant="source">disciplina nova</Badge>}
                    <PageTag file={file} page={item.page} onShowPage={setPage} />
                  </>
                }
                details={
                  <>
                    {/* The day and the hours stay on one line ("08:00–10:00"
                        never breaks); a long place may wrap. */}
                    {[...describe(item), ...(link && link !== CREATE_COURSE ? [`ligada a ${courseName.get(link)}`] : [])].map(
                      (part, index) => (
                        <span key={index} className={index < 2 ? "whitespace-nowrap" : undefined}>
                          {index > 0 && " · "}
                          {part}
                        </span>
                      ),
                    )}
                  </>
                }
                error={itemErrors[item.key]}
              >
                {isEditing && (
                  <form
                    ref={correctionForm.ref}
                    className="grid gap-4 rounded-[18px] border-2 border-border bg-surface p-4"
                    aria-label={`Corrigir ${label}`}
                    noValidate
                    onSubmit={(event) => {
                      event.preventDefault();
                      const form = new FormData(event.currentTarget);
                      update(item.key, (current) =>
                        correctSlot(current, {
                          weekday: String(form.get("weekday") ?? ""),
                          startTime: String(form.get("startTime") ?? ""),
                          endTime: String(form.get("endTime") ?? ""),
                          location: String(form.get("location") ?? ""),
                        }),
                      );
                      setEditing(null);
                    }}
                  >
                    <div className="grid gap-4 sm:grid-cols-2">
                      <SelectField name="weekday" label="Dia" items={WEEKDAY_ITEMS} defaultValue={values.weekday || undefined} />
                      <Field name="location" label="Local" defaultValue={values.location} maxLength={80} />
                      <Field name="startTime" label="Início" placeholder="HH:MM" defaultValue={values.startTime} />
                      <Field name="endTime" label="Fim" placeholder="HH:MM" defaultValue={values.endTime} />
                    </div>
                    <CorrectionButtons
                      canAccept={false}
                      onAccept={() => undefined}
                      onDiscard={() => {
                        setItems((list) => list.filter((other) => other.key !== item.key));
                        setEditing(null);
                      }}
                      onCancel={() => setEditing(null)}
                    />
                  </form>
                )}
              </ReviewItem>
            );
          })}
        </ul>
      )}

      <ConfirmBar
        label={`Confirmar ${pluralize(review.includedCount, "horário", "horários")}`}
        blockedReason={blockedReason}
        error={serverError}
        onConfirm={confirm}
        onDiscard={async () => failureMessage(await discardReadingAction(jobId))}
      />
      <UnsavedGuard hasChanges={() => decided !== initial || correctionForm.changed()} />
    </ReviewLayout>
  );
}
