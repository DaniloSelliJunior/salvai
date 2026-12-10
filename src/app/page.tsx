import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { listUserTerms } from "@/db/terms";
import { getCurrentUser } from "@/db/users";
import { localIsoDate, pickCurrentTerm } from "@/domain/current-term";

// No "Hoje" screen yet (future stage): open the current term, or ask for the
// first one.
export default async function Home() {
  const user = await getCurrentUser();
  const term = pickCurrentTerm(listUserTerms(await getDb(), user.id), localIsoDate());
  redirect(term ? `/terms/${term.id}` : "/terms/new");
}
