import { CourseBadge } from "@/components/courses/course-badge";
import type { CourseInfo } from "@/components/calendar/week-list";

// The key at the bottom of the Calendar: each course badge and "Sem aula".
export function CalendarLegend({ courses }: { courses: CourseInfo[] }) {
  return (
    <ul
      aria-label="Legenda"
      className="flex flex-wrap gap-x-4 gap-y-2 border-t-2 border-border pt-4 text-xs text-muted-foreground"
    >
      {courses.map((course) => (
        <li key={course.position} className="flex items-center gap-1.5">
          <CourseBadge name={course.name} position={course.position} size="xs" />
          {course.name}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span className="size-5 rounded-[6px] border-2 border-dashed border-no-class-dash bg-no-class-cell" aria-hidden />
        Sem aula
      </li>
    </ul>
  );
}
