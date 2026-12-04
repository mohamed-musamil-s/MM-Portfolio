/**
 * Sets the studio admin in MongoDB `admin_users` (docs/auth-security.md "Admin user").
 *
 *   npm run admin:set          development database (.env.development)
 *   npm run admin:set:prod     production database (.env.production)
 *
 * Asks for the email and the access code (typed hidden), stores the email and a
 * scrypt hash of the code, and replaces any admin stored before. Prints neither.
 * The hash format must match src/lib/server/auth/access-code.ts.
 *
 * One-time move from the old ADMIN_EMAIL / ADMIN_ACCESS_CODE variables:
 *   node --env-file=<env file> scripts/set-admin.mjs --from-env
 */
import { randomBytes, scrypt } from "node:crypto";
import { createInterface } from "node:readline";
import { MongoClient } from "mongodb";

const COST = { N: 16384, r: 8, p: 1 };
const SALT_BYTES = 16;
const KEY_BYTES = 64;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DIGITS = /^\d{4,8}$/;

const hashAccessCode = (code) =>
  new Promise((resolve, reject) => {
    const salt = randomBytes(SALT_BYTES);
    scrypt(code, salt, KEY_BYTES, { ...COST, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err
        ? reject(err)
        : resolve(["scrypt", COST.N, COST.r, COST.p, salt.toString("base64"), key.toString("base64")].join("$")),
    );
  });

const ask = (question, { hidden = false } = {}) =>
  new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      // Echo nothing while the code is typed.
      rl._writeToOutput = (text) => {
        if (text.includes(question)) rl.output.write(text);
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer.trim());
    });
  });

const readCredentials = async () => {
  if (process.argv.includes("--from-env")) {
    return { email: process.env.ADMIN_EMAIL?.trim() ?? "", code: process.env.ADMIN_ACCESS_CODE?.trim() ?? "" };
  }
  const email = await ask("Admin email: ");
  const code = await ask("Access code (hidden): ", { hidden: true });
  const again = await ask("Repeat the access code: ", { hidden: true });
  if (code !== again) throw new Error("The two access codes don't match.");
  return { email, code };
};

const main = async () => {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set (run through npm run admin:set).");
  const { email: rawEmail, code } = await readCredentials();
  const email = rawEmail.toLowerCase();
  if (!EMAIL.test(email) || email.length > 254) throw new Error("That isn't a valid email address.");
  if (code.length < 4 || code.length > 64) throw new Error("The access code must be 4–64 characters.");

  const now = new Date();
  const client = new MongoClient(uri);
  try {
    await client.connect();
    const db = client.db(process.env.MONGODB_DB?.trim() || "mm-portfolio");
    const admins = db.collection("admin_users");
    await admins.createIndex({ email: 1 }, { unique: true, name: "admin_email_unique" });
    await admins.updateOne(
      { email },
      {
        $set: {
          email,
          codeHash: await hashAccessCode(code),
          codeBoxes: DIGITS.test(code) ? code.length : null,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true },
    );
    // The studio has a single admin: any other stored admin is removed.
    const { deletedCount } = await admins.deleteMany({ email: { $ne: email } });
    console.log(
      `Studio admin saved in "${db.databaseName}"${deletedCount ? `; removed ${deletedCount} older admin(s)` : ""}.`,
    );
  } finally {
    await client.close();
  }
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
