import { NextResponse } from "next/server";
import { getUsdIls } from "@/lib/fx";

/** GET /api/fx → USD/ILS rate (ECB via Frankfurter, fallback exchangerate-api), cached 1 hour. */
export async function GET() {
  const fx = await getUsdIls();
  if (!fx) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  return NextResponse.json(fx, { headers: { "Cache-Control": "public, max-age=600" } });
}
