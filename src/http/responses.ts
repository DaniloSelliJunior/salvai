// Error format shared by every API route: { error: { code, message } }.
// `code` is for the code that calls the API; `message` is shown to the user.
export function errorResponse(
  status: number,
  code: string,
  message: string,
  extra?: Record<string, unknown>,
) {
  return Response.json({ error: { code, message }, ...extra }, { status });
}
