import { notFound } from "next/navigation";
import { z } from "zod";
import { AppShell } from "@/components/layout/app-shell";
import { getDb } from "@/db";
import { findUserTerm } from "@/db/materials";
import { getCurrentUser } from "@/db/users";

// Every screen inside a term shares the menu with that term selected.
// Another user's term looks the same as one that does not exist: 404.
export default async function TermLayout({ children, params }: LayoutProps<"/terms/[termId]">) {
  const { termId } = await params;
  if (!z.uuid().safeParse(termId).success) notFound();
  const user = await getCurrentUser();
  if (!findUserTerm(await getDb(), user.id, termId)) notFound();
  return <AppShell termId={termId}>{children}</AppShell>;
}
