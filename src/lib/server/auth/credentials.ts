import "server-only";
import { adminUsersCollection } from "../db/collections";
import { getDb } from "../db/mongodb";
import { getLogger } from "../logger";
import { hashAccessCode, verifyAccessCode } from "./access-code";

/*
 * The studio admin's credentials, stored in MongoDB `admin_users`
 * (docs/auth-security.md "Admin user"). Set with `npm run admin:set`.
 */

const log = getLogger("auth");

const normalizeEmail = (email: string): string => email.trim().toLowerCase();

/** A hash checked when the email is unknown, so a wrong email takes as long as a wrong code. */
let dummyHash: Promise<string> | undefined;
const unknownEmailHash = (): Promise<string> => (dummyHash ??= hashAccessCode("not-the-admin-code"));

export const verifyAdminCredentials = async (email: string, accessCode: string): Promise<boolean> => {
  const admins = adminUsersCollection(await getDb());
  const admin = await admins.findOne({ email: normalizeEmail(email) }, { projection: { codeHash: 1 } });
  if (!admin) {
    await verifyAccessCode(accessCode, await unknownEmailHash());
    if ((await admins.estimatedDocumentCount()) === 0) {
      log.warn("no studio admin stored: run `npm run admin:set` (scripts/set-admin.mjs)");
    }
    return false;
  }
  return verifyAccessCode(accessCode, admin.codeHash);
};

/** One box per digit on the login page when the admin's code is 4–8 digits; null means a single masked field. */
export const getAccessCodeBoxes = async (): Promise<number | null> => {
  const admins = await adminUsersCollection(await getDb())
    .find({}, { projection: { codeBoxes: 1 }, limit: 2 })
    .toArray();
  return admins.length === 1 ? (admins[0]?.codeBoxes ?? null) : null;
};
