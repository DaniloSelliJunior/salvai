import { z } from "zod";
import { maxUploadBytes } from "@/config";
import { getDb } from "@/db";
import { getCurrentUser } from "@/db/users";
import { isLocalSameOriginRequest } from "@/http/same-origin";
import { uploadMaterial } from "@/materials/upload-material";
import { getFileStorage, HardLinksNotSupportedError } from "@/storage";

// Room for the multipart boundaries and the text fields around the file.
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

const fieldsSchema = z.object({
  termId: z.uuid({ error: "Semestre inválido." }),
  courseId: z.uuid({ error: "Disciplina inválida." }).nullable(),
  allowDuplicate: z.boolean(),
});

function errorResponse(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status });
}

// Receives one file as multipart/form-data:
//   file            the file (PDF, JPEG, PNG or WebP)
//   termId          term it belongs to
//   courseId        course (optional; empty for term-wide files)
//   allowDuplicate  "true" to save even if the same file was already sent
export async function POST(request: Request) {
  if (!isLocalSameOriginRequest(request)) {
    return errorResponse(403, "forbidden_origin", "Envio recusado: origem não permitida.");
  }

  // Refuse a body that is too big before reading it.
  const maxBytes = maxUploadBytes();
  const maxMb = Math.round(maxBytes / (1024 * 1024));
  const length = Number(request.headers.get("content-length") ?? NaN);
  if (!Number.isFinite(length)) {
    return errorResponse(411, "length_required", "O envio precisa informar o tamanho (Content-Length).");
  }
  if (length > maxBytes + MULTIPART_OVERHEAD_BYTES) {
    return errorResponse(413, "too_large", `O arquivo passa de ${maxMb} MB.`);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return errorResponse(400, "invalid_form", "Envie o arquivo como multipart/form-data.");
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return errorResponse(400, "missing_file", "Nenhum arquivo foi enviado.");
  }
  const fields = fieldsSchema.safeParse({
    termId: form.get("termId"),
    courseId: form.get("courseId") || null,
    allowDuplicate: form.get("allowDuplicate") === "true",
  });
  if (!fields.success) {
    const message = fields.error.issues.map((issue) => issue.message).join(" ");
    return errorResponse(400, "invalid_fields", message);
  }

  const user = await getCurrentUser();
  let result;
  try {
    result = await uploadMaterial(
      { db: await getDb(), storage: await getFileStorage() },
      {
        userId: user.id,
        termId: fields.data.termId,
        courseId: fields.data.courseId,
        fileName: file.name,
        bytes: new Uint8Array(await file.arrayBuffer()),
        allowDuplicate: fields.data.allowDuplicate,
        maxBytes,
      },
    );
  } catch (error) {
    if (error instanceof HardLinksNotSupportedError) {
      return errorResponse(500, "storage_unsupported", error.message);
    }
    throw error;
  }

  if (result.ok) {
    return Response.json({ material: result.material }, { status: 201 });
  }
  switch (result.reason) {
    case "term_not_found":
      return errorResponse(404, result.reason, "Semestre não encontrado.");
    case "course_not_found":
      return errorResponse(404, result.reason, "Disciplina não encontrada neste semestre.");
    case "empty":
      return errorResponse(400, result.reason, "O arquivo está vazio.");
    case "too_large":
      return errorResponse(413, result.reason, `O arquivo passa de ${maxMb} MB.`);
    case "unsupported_type":
      return errorResponse(
        415,
        result.reason,
        "Formato não aceito. Envie PDF ou imagem (JPEG, PNG ou WebP).",
      );
    case "duplicate":
      return Response.json(
        {
          error: {
            code: "duplicate",
            message: "Este arquivo já foi enviado. Enviar mesmo assim?",
          },
          duplicate: result.duplicate,
        },
        { status: 409 },
      );
  }
}
