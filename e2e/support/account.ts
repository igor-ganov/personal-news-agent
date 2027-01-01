import { byRole, type App } from "@igor-ganov/e2e-toolkit";
import { LABELS, SEEDED_TOPICS, topicButton } from "../locators.js";
import { SIGN_IN } from "./requests.js";

/** Opens the app with a keystore that creates and answers keys on its own, like a phone's. */
export const openApp = async (app: App): Promise<void> => {
  await app.authenticator();
  await app.visit("/");
};

/**
 * Starts an account the way a person would here: a browser with no key
 * reports the launch prompt as dismissed rather than empty, so the app offers
 * a new account. Done when the app shows its home, the feed.
 */
export const signUp = async (app: App): Promise<void> => {
  await app.expecting(...SIGN_IN).click(byRole("button", { name: LABELS.newAccount }));
  await app.expecting(...SIGN_IN).see(byRole("heading", { name: LABELS.homeHeading, exact: true })).visible();
};

/** From the feed to the topic list, done when the fresh start's topics are on it. */
export const openTopics = async (app: App): Promise<void> => {
  await app.click(byRole("button", { name: LABELS.topicsLink, exact: true }));
  await app.expecting(...SIGN_IN).see(topicButton(SEEDED_TOPICS[0])).visible();
};

/** Starts an account and opens its topic list, where most journeys begin. */
export const startAccount = async (app: App): Promise<void> => {
  await signUp(app);
  await openTopics(app);
};
