import { z } from "zod";
import { getDb } from "@/db";
import { findUserMaterial } from "@/db/materials";
import { getCurrentUser } from "@/db/users";
import { inlineContentDisposition } from "@/http/content-disposition";
import { errorResponse } from "@/http/responses";
import { isLocalHost } from "@/http/same-origin";
import { FileNotFoundError, getFileStorage } from "@/storage";

// Same answer for "does not exist" and "belongs to someone else", so the
// response never reveals that another user's material exists.
const notFound = () => errorResponse(404, "not_found", "Material não encontrado.");

// Opens a material's file in the browser.
export async function GET(
  request: Request,
  ctx: RouteContext<"/api/materials/[id]/file">,
) {
  if (!isLocalHost(request)) {
    return errorResponse(403, "forbidden_origin", "Pedido recusado: origem não permitida.");
  }

  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return notFound();

  const user = await getCurrentUser();
  const material = findUserMaterial(await getDb(), user.id, id);
  if (!material) return notFound();

  let body: ReadableStream<Uint8Array>;
  try {
    body = await (await getFileStorage()).read(material.id);
  } catch (error) {
    if (error instanceof FileNotFoundError) {
      // A row without its file should never happen (see the upload order).
      console.error(`Material ${material.id} sem arquivo no disco.`);
      return errorResponse(404, "file_missing", "O arquivo deste material não está no disco.");
    }
    throw error;
  }

  return new Response(body, {
    headers: {
      // The type detected from the bytes at upload, never guessed again.
      "Content-Type": material.mimeType,
      // No Content-Length: Next.js drops it from route responses and sends
      // the stream in chunks (see docs/especificacao.md, section 8.5).
      // Show in the browser instead of downloading, with the original name.
      "Content-Disposition": inlineContentDisposition(material.originalName),
      // Do not let the browser guess another type (e.g. treat it as HTML).
      "X-Content-Type-Options": "nosniff",
      // Even if a file got rendered as a page, it runs with no scripts, no
      // forms and no access to the app's origin.
      "Content-Security-Policy": "sandbox",
      // Other sites cannot embed the file (<img>, <embed>, fetch no-cors).
      // Opening it directly or from the app's own pages still works.
      "Cross-Origin-Resource-Policy": "same-origin",
      // Personal files: never kept by shared caches.
      "Cache-Control": "private, no-store",
    },
  });
}
