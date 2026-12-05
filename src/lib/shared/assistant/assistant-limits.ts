/**
 * Limits of POST /api/assistant (docs/components/ASSISTANT_BUSINESS.md §5). Kept apart from
 * assistant-api.ts so the chat bot can read them without pulling zod into the page.
 */
export const ASSISTANT_LIMITS = { question: 300 } as const;
