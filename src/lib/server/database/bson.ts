import "server-only";
import { BSON } from "mongodb";
import { HIDDEN_PLACEHOLDER } from "@/lib/shared/database/edit";
import { HIDDEN_KEY } from "./explorer";

/* Helpers shared by Data Atlas editing and History (docs/screens/STUDIO_DATABASE_BUSINESS.md §5). */

/** A plain document or sub-document, not an array or a BSON value (ObjectId, Date, Long…). */
export const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype;

/** Canonical Extended JSON keeps every type, so equal text means an equal value. */
export const canonical = (value: unknown) => BSON.EJSON.stringify(value, { relaxed: false });

/** The document with every hidden value replaced, at any depth. */
export const mask = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(mask);
  }
  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [key, HIDDEN_KEY.test(key) ? HIDDEN_PLACEHOLDER : mask(inner)]),
    );
  }
  return value;
};
