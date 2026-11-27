import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, open, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { NextRequest, NextResponse } from "next/server";
import { MAX_CLIENT_TRYON_ATTEMPTS, type TryOnQuota } from "./quota";

const cookieName = "crema-tryon-session";
const quotaRoot = join(tmpdir(), "crema-tryon-quota-v1");
type Session = { id: string; role: TryOnQuota["role"] };

function sign(value: string) {
  const secret = process.env.TRYON_SESSION_SECRET;
  if (!secret) throw new Error("Missing try-on session signing key.");
  return createHmac("sha256", secret).update(value).digest();
}

export function getTryOnSession(request: NextRequest): Session | null {
  const token = request.cookies.get(cookieName)?.value;
  if (!token || !process.env.TRYON_SESSION_SECRET) return null;
  const match = /^([a-f0-9-]{36})\.(CLIENTE|ADMIN)\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match) return null;
  const [, id, role, signature] = match;
  const expected = sign(`${id}.${role}`);
  const received = Buffer.from(signature, "base64url");
  return received.length === expected.length && timingSafeEqual(received, expected)
    ? { id, role: role === "ADMIN" ? "ADMIN" : "CLIENTE" } : null;
}

export function saveTryOnSession(response: NextResponse, request: NextRequest, current?: Session | null, role: Session["role"] = "CLIENTE") {
  const session = { id: current?.id ?? randomUUID(), role };
  const value = `${session.id}.${role}`;
  response.cookies.set(cookieName, `${value}.${sign(value).toString("base64url")}`, {
    httpOnly: true, sameSite: "lax", path: "/",
    secure: request.nextUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https",
  });
}

export function validAdminKey(input: unknown) {
  const key = process.env.TRYON_ADMIN_KEY;
  if (!key || typeof input !== "string" || input.length > 512) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(key), digest(input));
}

function ignoreMissingDirectory(cause: unknown) {
  if ((cause as NodeJS.ErrnoException).code === "ENOENT") return [];
  throw cause;
}

export async function getTryOnQuota(session: Session): Promise<TryOnQuota> {
  if (session.role === "ADMIN") return { role: "ADMIN", remaining: null };
  const claims = await readdir(join(quotaRoot, session.id)).catch(ignoreMissingDirectory);
  return { role: "CLIENTE", remaining: Math.max(0, MAX_CLIENT_TRYON_ATTEMPTS - claims.length) };
}

export async function claimTryOnAttempt(session: Session): Promise<boolean> {
  if (session.role === "ADMIN") return true;
  const directory = join(quotaRoot, session.id);
  await mkdir(directory, { recursive: true });
  for (let slot = 1; slot <= MAX_CLIENT_TRYON_ATTEMPTS; slot++) {
    try {
      const claim = await open(join(directory, String(slot)), "wx");
      await claim.close();
      return true;
    } catch (cause) {
      if ((cause as NodeJS.ErrnoException).code !== "EEXIST") throw cause;
    }
  }
  return false;
}
