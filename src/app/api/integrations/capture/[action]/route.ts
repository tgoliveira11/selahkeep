import { captureSchemas } from "@/lib/validation/capture";
import { captureService } from "@/modules/integrations/services/capture";
import {
  requireFullyAuthenticatedUser,
  UnauthorizedError,
} from "@/lib/auth/session";
import { enforceRateLimit, RateLimitError } from "@/modules/rate-limit";
import { getClientIp } from "@/modules/security/ip/request-ip";

const reply = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const refuse = (status: number) =>
  reply({ error: "Capture unavailable" }, status);

export async function POST(
  request: Request,
  context: { params: Promise<{ action: string }> },
) {
  const { action } = await context.params;
  if (
    process.env.SELAHKEEP_CAPTURE_ENABLED !== "true" ||
    process.env.AUTH_API_KEYS_ENABLED !== "true" ||
    !Object.hasOwn(captureSchemas, action)
  )
    return refuse(404);

  const native = action === "redeem" || action === "authorize";
  const origin = request.headers.get("origin");
  const auth = request.headers.get("authorization");
  if (
    native
      ? origin || request.headers.has("cookie")
      : !origin || origin !== process.env.APP_BASE_URL || auth
  )
    return refuse(403);
  if (
    action === "authorize"
      ? !/^Bearer sp_[A-Za-z0-9_-]{43}$/.test(auth ?? "")
      : auth !== null
  )
    return refuse(401);
  const size = Number(request.headers.get("content-length"));
  if (
    !request.headers.get("content-type")?.startsWith("application/json") ||
    !Number.isSafeInteger(size) ||
    size < 2 ||
    size > (action === "commit" ? 4000000 : 512)
  )
    return refuse(400);
  const body = await request.json().catch(() => null);
  const schema = captureSchemas[action as keyof typeof captureSchemas];
  if (!schema.safeParse(body).success) return refuse(400);
  try {
    const owner = native
      ? undefined
      : (await requireFullyAuthenticatedUser()).id;
    await enforceRateLimit({
      operation: action === "commit" ? "notes.mutate" : "integrations.mcp",
      userId: owner,
      ip: getClientIp(request),
      endpoint: "capture." + action,
    });
    if (action === "redeem")
      return reply(await captureService.redeem(body.code));
    if (action === "authorize")
      return reply(
        await captureService.authorize(auth!.slice(7), body.id, body.digest),
      );
    if (!owner) return refuse(401);
    if (action === "list") return reply(await captureService.list(owner));
    if (action === "pair")
      return reply(await captureService.pair(owner, body.replace));
    if (action === "revoke")
      return reply(await captureService.revoke(owner, body.keyId));
    const { ticket, bundle } = captureSchemas.commit.parse(body);
    return reply(await captureService.commit(owner, ticket, bundle));
  } catch (error) {
    // Never echo bearer material, database diagnostics, request content or account state.
    if (error instanceof UnauthorizedError) return refuse(401);
    if (error instanceof RateLimitError) return refuse(429);
    return refuse(409);
  }
}
