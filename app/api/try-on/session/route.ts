import { NextRequest, NextResponse } from "next/server";
import { getTryOnQuota, getTryOnSession, saveTryOnSession } from "@/lib/tryon/quota-server";
import { MAX_CLIENT_TRYON_ATTEMPTS, type TryOnQuota } from "@/lib/tryon/quota";

export async function GET(request: NextRequest) {
  const headers = { "Cache-Control": "no-store" };
  if (!process.env.TRYON_SESSION_SECRET) return NextResponse.json({}, { status: 503, headers });
  const session = getTryOnSession(request);
  const quota: TryOnQuota = session ? await getTryOnQuota(session) : { role: "CLIENTE", remaining: MAX_CLIENT_TRYON_ATTEMPTS };
  const response = NextResponse.json(quota, { headers });
  if (!session) saveTryOnSession(response, request);
  return response;
}
