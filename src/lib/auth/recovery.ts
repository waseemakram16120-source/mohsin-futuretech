import "server-only";

import { cookies } from "next/headers";
import type { createClient } from "@/lib/supabase/server";

/**
 * Password-reset sessions.
 *
 * /reset-password sets a new password WITHOUT asking for the current one, so
 * it must only work for a session that came from an emailed recovery link —
 * not for someone who finds a signed-in laptop. Two checks, both server-side:
 *
 * 1. The session's verified access token says it was created from an email
 *    link (`amr` method "otp"), not a password sign-in ("password").
 * 2. /auth/confirm marked this exact session (its `session_id`) as a
 *    recovery session in an httpOnly cookie, so a sign-up confirmation link
 *    does not count.
 */
export const RECOVERY_COOKIE = "mft_recovery";
export const RECOVERY_MAX_AGE = 60 * 60; // the reset link itself expires in 1 hour

type Supabase = Awaited<ReturnType<typeof createClient>>;

interface SessionClaims {
  sessionId: string;
  fromEmailLink: boolean;
}

async function sessionClaims(supabase: Supabase): Promise<SessionClaims | null> {
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) return null;
  const claims = data.claims as { session_id?: unknown; amr?: unknown };
  if (typeof claims.session_id !== "string") return null;
  const amr = Array.isArray(claims.amr) ? (claims.amr as Array<{ method?: unknown }>) : [];
  return { sessionId: claims.session_id, fromEmailLink: amr.some((m) => m?.method === "otp") };
}

/** Called by /auth/confirm right after a recovery link was verified. */
export async function markRecoverySession(supabase: Supabase): Promise<void> {
  const claims = await sessionClaims(supabase);
  if (!claims?.fromEmailLink) return;
  (await cookies()).set(RECOVERY_COOKIE, claims.sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && !(process.env.NEXT_PUBLIC_SITE_URL ?? "").startsWith("http://localhost"),
    path: "/",
    maxAge: RECOVERY_MAX_AGE,
  });
}

export async function isRecoverySession(supabase: Supabase): Promise<boolean> {
  const marker = (await cookies()).get(RECOVERY_COOKIE)?.value;
  if (!marker) return false;
  const claims = await sessionClaims(supabase);
  return Boolean(claims?.fromEmailLink && claims.sessionId === marker);
}

export async function clearRecoverySession(): Promise<void> {
  (await cookies()).delete(RECOVERY_COOKIE);
}
