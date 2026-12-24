import { createTermAction } from "@/actions/terms";
import { AppShell } from "@/components/layout/app-shell";
import { TermForm } from "@/components/terms/term-form";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { Toni } from "@/components/brand/toni";
import { CalendarPlus } from "lucide-react";
import { getDb } from "@/db";
import { listUserTerms } from "@/db/terms";
import { getCurrentUser } from "@/db/users";
import { localIsoDate } from "@/domain/current-term";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function NewTermPage() {
  // Toni waves on the very first screen (no term yet); afterwards, the usual pose.
  const user = await getCurrentUser();
  const first = listUserTerms(await getDb(), user.id).length === 0;
  return (
    <AppShell>
      <PageHeader title="Novo semestre" description="Comece pelo nome e pelas datas. Disciplinas e arquivos vêm depois." />
      <PageBody>
        <div className="grid max-w-3xl items-center gap-8 md:grid-cols-[1fr_auto]">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2.5">
                <span className="flex size-9 items-center justify-center rounded-[10px] bg-muted text-muted-foreground">
                  <CalendarPlus className="size-5" aria-hidden />
                </span>
                Dados do semestre
              </CardTitle>
              <CardDescription>
                Cursos anuais ou trimestrais usam o mesmo cadastro, com outro nome e outras datas.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TermForm action={createTermAction} today={localIsoDate()} />
            </CardContent>
          </Card>
          <Toni pose={first ? "acenando" : "positivo"} size={200} className="hidden md:block" />
        </div>
      </PageBody>
    </AppShell>
  );
}
