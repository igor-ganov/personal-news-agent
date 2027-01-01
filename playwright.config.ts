import { defineConfig, devices } from "@playwright/test";
import { withCeilings } from "@igor-ganov/e2e-toolkit/config";

const API_PORT = 18787;
// Not Astro's default 4321: Windows (Hyper-V) can reserve the range around it.
const APP_PORT = 14321;
const APP_ORIGIN = `http://localhost:${APP_PORT}`;
// Starting the servers is not a wait of a test: wrangler and Astro compile first.
const SERVER_START_MS = 120_000;

/**
 * The app as a user meets it: the real web build against a real Worker on a
 * freshly migrated local database. The browser holds a virtual authenticator,
 * so passkey sign-in runs the same WebAuthn code a phone runs.
 *
 * Every wait comes from the toolkit's one knob, `E2E_MAX_WAIT_MS`.
 */
export default defineConfig(
  withCeilings({
    testDir: "./e2e",
    reporter: "list",
    use: {
      baseURL: APP_ORIGIN,
      ...devices["Desktop Chrome"],
    },
    webServer: [
      {
        command: "node e2e/support/start-api.mjs",
        url: `http://127.0.0.1:${API_PORT}/health`,
        env: { E2E_API_PORT: String(API_PORT), E2E_APP_ORIGIN: APP_ORIGIN },
        reuseExistingServer: false,
        stdout: "pipe",
        timeout: SERVER_START_MS,
      },
      {
        command: `pnpm --filter @pna/mobile exec astro dev --port ${APP_PORT}`,
        url: APP_ORIGIN,
        env: { PUBLIC_PNA_API_URL: `http://localhost:${API_PORT}`, PUBLIC_PNA_DIAGRAMS: "off" },
        reuseExistingServer: false,
        timeout: SERVER_START_MS,
      },
    ],
  }),
);
