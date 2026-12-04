import "server-only";
import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

/*
 * Access-code hashing (docs/auth-security.md "Admin user"). Stored as
 * `scrypt$N$r$p$salt$hash` (base64), so the cost can be raised later without
 * breaking stored codes. scripts/set-admin.mjs writes the same format.
 */

const SCHEME = "scrypt";
const COST = { N: 16384, r: 8, p: 1 } as const;
const SALT_BYTES = 16;
const KEY_BYTES = 64;

const derive = (code: string, salt: Buffer, options: ScryptOptions): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    scrypt(code, salt, KEY_BYTES, { ...options, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    );
  });

export const hashAccessCode = async (code: string): Promise<string> => {
  const salt = randomBytes(SALT_BYTES);
  const key = await derive(code.trim(), salt, COST);
  return [SCHEME, COST.N, COST.r, COST.p, salt.toString("base64"), key.toString("base64")].join("$");
};

/** False for a wrong code and for a hash it can't read; never throws on bad input. */
export const verifyAccessCode = async (code: string, stored: string): Promise<boolean> => {
  const [scheme, n, r, p, salt, hash] = stored.split("$");
  if (scheme !== SCHEME || !salt || !hash) {
    return false;
  }
  const expected = Buffer.from(hash, "base64");
  const key = await derive(code.trim(), Buffer.from(salt, "base64"), { N: Number(n), r: Number(r), p: Number(p) });
  return key.length === expected.length && timingSafeEqual(key, expected);
};
