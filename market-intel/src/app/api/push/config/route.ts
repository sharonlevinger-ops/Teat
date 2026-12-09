import { NextResponse } from "next/server";
import { pushConfigured, vapidPublicKey } from "@/lib/push";

/** GET /api/push/config → VAPID public key (not secret) and whether push is set up on the server. */
export async function GET() {
  return NextResponse.json({ enabled: pushConfigured(), public_key: vapidPublicKey() });
}
