import { AppSidebar } from "@/components/layout/app-sidebar";
import { CONTENT_ID, SkipLink } from "@/components/layout/skip-link";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { getDb } from "@/db";
import { listTermCourses, listUserTerms } from "@/db/terms";
import { getCurrentUser } from "@/db/users";
import { localIsoDate, pickCurrentTerm } from "@/domain/current-term";

// Menu + content, shared by every screen. The menu shows the term being
// viewed or, when none is (e.g. "Novo semestre"), the current term.
export async function AppShell({
  termId,
  children,
}: {
  termId?: string;
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  const db = await getDb();
  const terms = listUserTerms(db, user.id);
  const currentTerm =
    terms.find((term) => term.id === termId) ?? pickCurrentTerm(terms, localIsoDate());
  const courses = currentTerm ? listTermCourses(db, currentTerm.id) : [];

  return (
    <SidebarProvider>
      <SkipLink />
      <AppSidebar
        terms={terms.map(({ id, name }) => ({ id, name }))}
        currentTerm={currentTerm && { id: currentTerm.id, name: currentTerm.name }}
        courses={courses.map(({ id, name }) => ({ id, name }))}
      />
      <SidebarInset id={CONTENT_ID} tabIndex={-1} className="outline-none">{children}</SidebarInset>
    </SidebarProvider>
  );
}
