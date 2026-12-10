import { createTermAction } from "@/actions/terms";
import { AppShell } from "@/components/layout/app-shell";
import { TermForm } from "@/components/terms/term-form";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { Toni } from "@/components/brand/toni";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function NewTermPage() {
  return (
    <AppShell>
      <PageHeader title="Novo semestre" />
      <PageBody>
        <div className="grid max-w-3xl items-center gap-6 md:grid-cols-[1fr_auto]">
          <Card>
            <CardHeader>
              <CardTitle>Dados do semestre</CardTitle>
              <CardDescription>
                Cursos anuais ou trimestrais usam o mesmo cadastro, com outro nome e outras datas.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TermForm action={createTermAction} />
            </CardContent>
          </Card>
          <Toni size={180} className="hidden md:block" />
        </div>
      </PageBody>
    </AppShell>
  );
}
