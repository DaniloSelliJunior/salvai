"use client"; // error boundaries are Client Components

import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { Toni } from "@/components/brand/toni";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// The app's error page (an unexpected error in a screen). It never shows the
// error itself: in production Next only sends a code, and the details are in
// the terminal where the app runs. `retry` renders the screen again.
export default function AppError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-5 px-6 py-14 text-center">
      <Toni pose="tonto" size={230} phoneSize={180} />
      <div className="grid gap-2">
        <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">Algo deu errado</h1>
        <p className="text-[15px] text-muted-foreground">
          Esta tela não abriu. Tente de novo; se continuar, o terminal onde o app roda mostra o
          motivo (por exemplo, migrações faltando: rode <code>npm run db:migrate</code>).
        </p>
      </div>
      <div className="grid w-full gap-2 sm:flex sm:w-auto">
        <Button type="button" onClick={() => retry()} className="w-full sm:w-auto">
          <RotateCcw aria-hidden />
          Tentar de novo
        </Button>
        <Link href="/" className={cn(buttonVariants({ variant: "outline" }), "w-full sm:w-auto")}>
          Voltar ao início
        </Link>
      </div>
    </main>
  );
}
