import crypto from "crypto";

function resolveJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured && configured.length >= 32) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "CRITICAL SECURITY CONFIGURATION ERROR: JWT_SECRET must be set to at least 32 characters in production."
    );
  }
  return configured || "evoalliance_dev_only_ephemeral_secret_min_32_bytes_required";
}

function base64UrlEncode(data: string | Buffer): string {
  return Buffer.from(data)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(str: string): string {
  let base64 = str.replace(/-/g, "+").replace(/_/g, "/");
  while (base64.length % 4) {
    base64 += "=";
  }
  return Buffer.from(base64, "base64").toString("utf8");
}

export type JwtPayload = {
  sub: string;
  email: string;
  role?: string;
  ecosystemSub?: string;
  iat?: number;
  exp?: number;
  [key: string]: unknown;
};

/**
 * Signs a payload into an HMAC-SHA256 JWT string.
 * Default expiration: 14 days (1209600 seconds).
 */
export function signJwt(
  payload: JwtPayload,
  expiresInSeconds: number = 60 * 60 * 24 * 14
): string {
  const secret = resolveJwtSecret();
  const header = {
    alg: "HS256",
    typ: "JWT",
  };

  const now = Math.floor(Date.now() / 1000);
  const fullPayload: JwtPayload = {
    ...payload,
    iat: now,
    exp: now + expiresInSeconds,
  };

  const headerEncoded = base64UrlEncode(JSON.stringify(header));
  const payloadEncoded = base64UrlEncode(JSON.stringify(fullPayload));

  const dataToSign = `${headerEncoded}.${payloadEncoded}`;
  const signature = crypto
    .createHmac("sha256", secret)
    .update(dataToSign)
    .digest();
  const signatureEncoded = base64UrlEncode(signature);

  return `${dataToSign}.${signatureEncoded}`;
}

/**
 * Verifies and decodes an HMAC-SHA256 JWT string with strict header & timing-safe signature validation.
 */
export function verifyJwt<T extends JwtPayload = JwtPayload>(token: string): T | null {
  try {
    const secret = resolveJwtSecret();
    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const [headerEncoded, payloadEncoded, signatureEncoded] = parts;
    const header = JSON.parse(base64UrlDecode(headerEncoded)) as {
      alg?: string;
      typ?: string;
    };
    if (header.alg !== "HS256") {
      return null;
    }

    const dataToSign = `${headerEncoded}.${payloadEncoded}`;
    const expectedSignature = crypto
      .createHmac("sha256", secret)
      .update(dataToSign)
      .digest();
    const expectedSignatureEncoded = base64UrlEncode(expectedSignature);

    const sigBuf = Buffer.from(signatureEncoded);
    const expBuf = Buffer.from(expectedSignatureEncoded);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const payload: T = JSON.parse(base64UrlDecode(payloadEncoded));
    const now = Math.floor(Date.now() / 1000);

    if (typeof payload.exp === "number" && payload.exp < now) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}
