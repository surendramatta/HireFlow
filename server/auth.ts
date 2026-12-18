import type { NextFunction, Request, Response } from "express";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";

// Firebase ID tokens are RS256 JWTs signed by securetoken@system.gserviceaccount.com.
// Verifying them here lets the Express API trust the caller without a service
// account: the signature, issuer, audience and expiry are all checked against
// Google's published key set for the configured project.
const FIREBASE_JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")
);

export type AuthedUser = { uid: string; email?: string; anonymous: boolean };

/** Pure claim validation, separated from signature checks so it can be tested offline. */
export function validateFirebaseClaims(payload: JWTPayload, projectId: string, nowSeconds = Math.floor(Date.now() / 1000)): AuthedUser {
  if (!projectId) throw new Error("projectId is required");
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) throw new Error("wrong issuer");
  if (payload.aud !== projectId) throw new Error("wrong audience");
  if (typeof payload.sub !== "string" || payload.sub.length === 0 || payload.sub.length > 128) throw new Error("missing subject");
  if (typeof payload.auth_time !== "number" || payload.auth_time > nowSeconds + 300) throw new Error("invalid auth_time");
  if (typeof payload.exp !== "number" || payload.exp <= nowSeconds) throw new Error("token expired");
  const firebase = (payload.firebase ?? {}) as { sign_in_provider?: string };
  return {
    uid: payload.sub,
    email: typeof payload.email === "string" ? payload.email : undefined,
    anonymous: firebase.sign_in_provider === "anonymous",
  };
}

export async function verifyFirebaseIdToken(token: string, projectId: string): Promise<AuthedUser> {
  const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
    algorithms: ["RS256"],
  });
  return validateFirebaseClaims(payload, projectId);
}

declare module "express-serve-static-core" {
  interface Request {
    user?: AuthedUser;
  }
}

/** Requires a valid Firebase ID token in `Authorization: Bearer <token>`. Fails closed when unconfigured. */
export function requireFirebaseUser() {
  return async (req: Request, res: Response, next: NextFunction) => {
    const projectId = process.env.VITE_FIREBASE_PROJECT_ID ?? "";
    if (!projectId) {
      return res.status(503).json({ error: "auth_not_configured", message: "Firebase is not configured on the server." });
    }
    const match = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? "");
    if (!match) {
      return res.status(401).json({ error: "unauthenticated", message: "Sign in to use this feature." });
    }
    try {
      req.user = await verifyFirebaseIdToken(match[1], projectId);
      return next();
    } catch {
      return res.status(401).json({ error: "unauthenticated", message: "Your session expired. Sign in again." });
    }
  };
}

type Bucket = { count: number; resetAt: number };

/** Fixed-window limiter keyed by user id. Per-process: fine for a single-instance deployment. */
export function createRateLimiter(limit: number, windowMs: number, now: () => number = Date.now) {
  const buckets = new Map<string, Bucket>();
  return {
    check(key: string): { allowed: boolean; retryAfterSeconds: number } {
      const t = now();
      if (buckets.size > 10_000) {
        for (const [k, b] of buckets) if (b.resetAt <= t) buckets.delete(k);
      }
      const current = buckets.get(key);
      if (!current || current.resetAt <= t) {
        buckets.set(key, { count: 1, resetAt: t + windowMs });
        return { allowed: true, retryAfterSeconds: 0 };
      }
      if (current.count >= limit) {
        return { allowed: false, retryAfterSeconds: Math.ceil((current.resetAt - t) / 1000) };
      }
      current.count += 1;
      return { allowed: true, retryAfterSeconds: 0 };
    },
  };
}

export function rateLimitByUser(limiter: ReturnType<typeof createRateLimiter>) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.user?.uid ?? req.ip ?? "anonymous";
    const result = limiter.check(key);
    if (!result.allowed) {
      res.setHeader("Retry-After", String(result.retryAfterSeconds));
      return res.status(429).json({ error: "rate_limited", message: "Too many requests. Wait a moment and try again." });
    }
    return next();
  };
}
