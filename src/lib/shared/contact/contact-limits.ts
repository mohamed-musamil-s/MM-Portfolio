/**
 * Field limits of the contact form (docs/features/CONTACT_MESSAGES.md). Kept apart from
 * contact-schema.ts so the form can read them without pulling zod into the first load.
 */
export const CONTACT_LIMITS = { name: 80, email: 120, topic: 40, messageMin: 10, messageMax: 4000 } as const;
