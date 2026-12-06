import { z } from "zod";
import type { HomeSection } from "../content/home-sections";
import type { AssistantLink } from "./engine";
import { ASSISTANT_LIMITS } from "./assistant-limits";

/** POST /api/assistant (docs/components/ASSISTANT_BUSINESS.md §5): shared by the widget and the route. */

export { ASSISTANT_LIMITS };

export const assistantRequestSchema = z.object({
  question: z.string().trim().min(1).max(ASSISTANT_LIMITS.question),
  /** Both or neither: they continue an earlier chat. */
  chatId: z
    .string()
    .regex(/^[a-f0-9]{24}$/)
    .optional(),
  token: z
    .string()
    .regex(/^[A-Za-z0-9_-]{20,64}$/)
    .optional(),
});

export type AssistantRequest = z.infer<typeof assistantRequestSchema>;

export type AssistantReply = {
  chatId: string;
  token: string;
  answer: { body: string; section: HomeSection | null; suggestions: boolean; links: AssistantLink[] };
};
