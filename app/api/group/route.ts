import { env } from "cloudflare:workers";
import { handle } from "../../../lib/service.ts";
export async function POST(request: Request) {
  try {
    return await handle(request, env.DB);
  } catch {
    return Response.json({ error: "База временно недоступна. Повторите попытку." }, { status: 503 });
  }
}
