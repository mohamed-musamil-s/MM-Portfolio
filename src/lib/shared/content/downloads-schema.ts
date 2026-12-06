import { z } from "zod";
import { isAllowedDownloadSource } from "../downloads";

/**
 * Files served from the site's own address, `/api/download/{key}` (docs/features/DOWNLOADS.md §3).
 * Read on the server only: the source addresses never reach the browser.
 */

const downloadFileSchema = z.object({
  /** The address part: `resume` → /api/download/resume. */
  key: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Lowercase letters, digits and dashes only."),
  /** The name the visitor's browser saves the file under. */
  fileName: z
    .string()
    .trim()
    .min(5)
    .max(80)
    .regex(/^[\w\-. ()]+\.pdf$/i, "Letters, digits, _ - . ( ) and spaces, ending in .pdf."),
  /** Where the file is stored: https on an allowed host. */
  source: z
    .string()
    .trim()
    .max(400)
    .refine(isAllowedDownloadSource, "Use an https address on an allowed host (raw.githubusercontent.com)."),
});

export const downloadsContentSchema = z.object({
  files: z
    .array(downloadFileSchema)
    .max(10)
    .refine((files) => new Set(files.map((file) => file.key)).size === files.length, "Each key must be unique."),
});

export type DownloadsContent = z.infer<typeof downloadsContentSchema>;
export type DownloadFile = DownloadsContent["files"][number];
