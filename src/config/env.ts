import { z } from 'zod';

const optionalString = z
  .string()
  .optional()
  .transform((val) => {
    const trimmed = val?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : undefined;
  });

const EnvSchema = z.object({
  VITE_FIREBASE_API_KEY: optionalString,
  VITE_FIREBASE_AUTH_DOMAIN: optionalString,
  VITE_FIREBASE_PROJECT_ID: optionalString,
  VITE_FIREBASE_STORAGE_BUCKET: optionalString,
  VITE_FIREBASE_MESSAGING_SENDER_ID: optionalString,
  VITE_FIREBASE_APP_ID: optionalString,
  VITE_GEMINI_API_KEY: optionalString,
  VITE_GOOGLE_CLIENT_ID: optionalString,
});

export type AppEnv = z.infer<typeof EnvSchema>;

const parsed = EnvSchema.safeParse(import.meta.env);

export const env: AppEnv = parsed.success
  ? parsed.data
  : {
      VITE_FIREBASE_API_KEY: undefined,
      VITE_FIREBASE_AUTH_DOMAIN: undefined,
      VITE_FIREBASE_PROJECT_ID: undefined,
      VITE_FIREBASE_STORAGE_BUCKET: undefined,
      VITE_FIREBASE_MESSAGING_SENDER_ID: undefined,
      VITE_FIREBASE_APP_ID: undefined,
      VITE_GEMINI_API_KEY: undefined,
      VITE_GOOGLE_CLIENT_ID: undefined,
    };

export const isFirebaseConfigured = Boolean(
  env.VITE_FIREBASE_API_KEY &&
    env.VITE_FIREBASE_PROJECT_ID &&
    env.VITE_FIREBASE_APP_ID,
);

export const isGeminiConfigured = Boolean(env.VITE_GEMINI_API_KEY);

export const isGoogleCalendarConfigured = Boolean(env.VITE_GOOGLE_CLIENT_ID);
