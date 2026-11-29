import { Platform } from "react-native";

// Zentrale API-Konfiguration fuer TrinkDuell.
// In Produktion spricht die App den Cloudflare Worker `trinkduell-api` unter
// https://api.trinkduell.com an. Fuer lokales Testen gegen `npm run api:dev`
// (`wrangler dev` auf Port 8787) kurz auf "local" umstellen und vor dem Commit
// wieder auf "production" zuruecksetzen.
export const ACTIVE_ENV: "local" | "production" = "production";

// Set to true to bypass network requests entirely and use local mock data instantly
export const USE_MOCK_ONLY = false;

const PRODUCTION_API_URL = "https://api.trinkduell.com";

// Lokaler Cloudflare Worker (`wrangler dev`, Standard-Port 8787;
// 10.0.2.2 im Android-Emulator, localhost fuer iOS/Web)
const LOCAL_API_URL = Platform.OS === "android" ? "http://10.0.2.2:8787" : "http://localhost:8787";

function resolveApiUrl(env: "local" | "production"): string {
  return env === "production" ? PRODUCTION_API_URL : LOCAL_API_URL;
}

export const API_URL = resolveApiUrl(ACTIVE_ENV);
