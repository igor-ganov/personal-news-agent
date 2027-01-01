import { generateKeyPairSync, randomBytes } from "node:crypto";
import { test as base, type CDPSession, type Page } from "@playwright/test";
import type { App } from "@igor-ganov/e2e-toolkit";
import { appOf } from "@igor-ganov/e2e-toolkit/setup";

/**
 * A phone's keystore the spec can reach into: it holds discoverable
 * credentials, approves every prompt on its own, and can be handed a key the
 * server has never seen, or lose one.
 *
 * The toolkit's `app.authenticator()` gives the same keystore with no handle
 * on its keys, so this is the one place a spec's Playwright page is touched:
 * the Chrome DevTools WebAuthn domain, reached through the toolkit's `./setup`
 * boundary, which hands back the network-aware App of the same page.
 */
export type Keystore = Readonly<{
  /**
   * Adds a key the phone still holds for an account the server has forgotten —
   * what the old "agent-…" keys were after the accounts were wiped. Its id is
   * all zeros so it sorts first: Chrome's test authenticator answers an open
   * prompt with the lowest id, which makes the leftover the key it picks, as a
   * person on the phone might.
   */
  addLeftover: () => Promise<void>;
  /** Deletes the leftover key from the phone. */
  removeLeftover: () => Promise<void>;
}>;

const OPTIONS = {
  protocol: "ctap2",
  transport: "internal",
  hasResidentKey: true,
  hasUserVerification: true,
  isUserVerified: true,
  automaticPresenceSimulation: true,
} as const;

const LEFTOVER_ID = Buffer.alloc(16).toString("base64");

const leftover = () => {
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  return {
    credentialId: LEFTOVER_ID,
    isResidentCredential: true,
    rpId: "localhost",
    privateKey: privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"),
    userHandle: randomBytes(16).toString("base64"),
    signCount: 0,
  };
};

const keystoreOf = (cdp: CDPSession, authenticatorId: string): Keystore => ({
  addLeftover: async () => {
    await cdp.send("WebAuthn.addCredential", { authenticatorId, credential: leftover() });
  },
  removeLeftover: async () => {
    await cdp.send("WebAuthn.removeCredential", { authenticatorId, credentialId: LEFTOVER_ID });
  },
});

const openKeystore = async (page: Page): Promise<Keystore> => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", { options: OPTIONS });
  return keystoreOf(cdp, authenticatorId);
};

type KeystoreFixtures = Readonly<{ app: App; keystore: Keystore }>;

const withKeystore = base.extend<KeystoreFixtures>({
  app: async ({ page }, use) => {
    await use(appOf(page));
  },
  keystore: async ({ page }, use) => {
    await use(await openKeystore(page));
  },
});

/** A test whose page has a keystore the spec holds; nothing of Playwright's reaches its body. */
export const testWithKeystore: (name: string, body: (fixtures: KeystoreFixtures) => Promise<void>) => void =
  withKeystore;
