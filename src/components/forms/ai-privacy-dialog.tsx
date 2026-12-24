"use client";

import { ShieldAlert } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// Privacy notice of the free AI tier (docs/especificacao.md, section 4), before the first
// thing sent to it: a file to read or the text of the grading rule, with the
// names and kinds of the assessments.
export function AiPrivacyDialog({
  open,
  sends,
  pending,
  onCancel,
  onAccept,
}: {
  open: boolean;
  sends: "file" | "text";
  pending: boolean;
  onCancel: () => void;
  onAccept: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <ShieldAlert className="size-5 shrink-0" aria-hidden />
            Antes da primeira leitura por IA
          </AlertDialogTitle>
          <AlertDialogDescription render={<div />} className="grid gap-2 text-left">
            <p>
              O {sends === "file" ? "arquivo" : "texto"} vai para o Google, que faz a leitura (Gemini, camada gratuita). Nessa
              camada, o Google pode usar o conteúdo para melhorar os produtos dele, e pessoas podem ler o que foi enviado.
            </p>
            <p>
              {sends === "file"
                ? "Não envie dados sensíveis: recorte a matrícula e outros dados pessoais dos prints antes de enviar."
                : "São enviados o trecho do plano que está na tela e os nomes e tipos das avaliações, não o arquivo nem as notas."}{" "}
              Este aviso aparece só uma vez.
            </p>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Não enviar</AlertDialogCancel>
          <AlertDialogAction disabled={pending} onClick={onAccept}>
            Enviar para leitura
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
