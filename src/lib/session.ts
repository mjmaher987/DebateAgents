import "server-only";
import { cookies } from "next/headers";
import { createHmac, randomUUID } from "crypto";

const COOKIE = "da_sid";

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("SESSION_SECRET is missing or too short.");
  return s;
}

/** Stable anonymous identity: random id in an HttpOnly cookie; only its HMAC is ever stored. */
export async function identityHash(): Promise<string> {
  const jar = await cookies();
  let sid = jar.get(COOKIE)?.value;
  if (!sid || !/^[0-9a-f-]{36}$/.test(sid)) {
    sid = randomUUID();
    jar.set(COOKIE, sid, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return createHmac("sha256", secret()).update(sid).digest("hex");
}
