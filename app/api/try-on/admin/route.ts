import { NextRequest, NextResponse } from "next/server";
import { getTryOnSession, saveTryOnSession, validAdminKey } from "@/lib/tryon/quota-server";

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin !== `http://${host}` && origin !== `https://${host}`) return new NextResponse(null, { status: 403 });
  if (!process.env.TRYON_SESSION_SECRET) return new NextResponse(null, { status: 503 });

  const data = await request.formData().catch(() => null);
  const session = getTryOnSession(request);
  const logout = data?.get("action") === "logout";
  const accepted = logout || validAdminKey(data?.get("key"));
  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: accepted ? "/probador" : "/admin/acceso-probador?error=1" },
  });
  if (accepted) saveTryOnSession(response, request, session, logout ? "CLIENTE" : "ADMIN");
  return response;
}
