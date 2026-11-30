import { createDemoRepo } from "./demo";
import { createFirebaseRepo } from "./firebase";
import type { Repo } from "./types";

// Elige la implementación según si configuraste Firebase en .env.local.
const env = import.meta.env;

export const firebaseConfigured = Boolean(env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_API_KEY);

export const repo: Repo = firebaseConfigured
  ? createFirebaseRepo({
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      appId: env.VITE_FIREBASE_APP_ID,
    })
  : createDemoRepo();

export type { Repo } from "./types";
