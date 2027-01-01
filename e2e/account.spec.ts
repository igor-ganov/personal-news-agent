import { byRole, ensure } from "@igor-ganov/e2e-toolkit";
import { LABELS, SEEDED_TOPICS, topicButton } from "./locators.js";
import { openTopics } from "./support/account.js";
import { testWithKeystore } from "./support/keystore.js";
import { SIGN_IN, STATE_SENT } from "./support/requests.js";

testWithKeystore("the app opens on a passkey prompt, and a leftover key never leads to a second account", async ({ app, keystore }) => {
  await keystore.addLeftover();
  const signingIn = app.expecting(...SIGN_IN);

  // Opening the app is the sign-in. The phone offers the only key it has, a
  // leftover the server does not know, and the app starts the account itself.
  await app.visit("/");
  await signingIn.see(byRole("heading", { name: LABELS.homeHeading, exact: true })).visible();
  await openTopics(app);
  for (const title of SEEDED_TOPICS) await signingIn.see(topicButton(title)).visible();

  // Closing and reopening the app must not ask again or empty the list.
  await app.reload();
  for (const title of SEEDED_TOPICS) await signingIn.see(topicButton(title)).visible();

  // Delete one topic and send it to the account without waiting for autosync.
  const doomed = SEEDED_TOPICS[5];
  await app.click(topicButton(doomed));
  await app.click(byRole("tab", { name: LABELS.aboutTab }));
  await app.click(byRole("button", { name: LABELS.deleteTopic }));
  // Deleting takes everything under the topic, so the app asks once more.
  await app.click(byRole("button", { name: LABELS.confirmDelete }));
  await app.see(topicButton(doomed)).count(0);
  await app.visit("/#/account");
  const synced = await app.network.answer(STATE_SENT, () =>
    app.expecting(STATE_SENT).click(byRole("button", { name: LABELS.sync })),
  );
  ensure.equal(synced.status, 200, "the account took the device's data");

  // Signing out and back in lands in the same account: the prompt offers the
  // account's key only, not the leftover that would start an empty one.
  await signingIn.click(byRole("button", { name: LABELS.signOut }));
  // Signing out reloads the app, which signs in again on its own and opens on the feed.
  await signingIn.see(byRole("heading", { name: LABELS.homeHeading, exact: true })).visible();
  await openTopics(app);
  for (const title of SEEDED_TOPICS.slice(0, 5)) await signingIn.see(topicButton(title)).visible();
  await signingIn.see(topicButton(doomed)).count(0);

  // With the leftover deleted, a device that knows nothing but the key finds
  // the account by it, and the account's copy is the truth.
  await keystore.removeLeftover();
  await app.run(() => {
    globalThis.localStorage.clear();
    globalThis.location.hash = "#/topics";
  });
  await app.reload();
  for (const title of SEEDED_TOPICS.slice(0, 5)) await signingIn.see(topicButton(title)).visible();
  await signingIn.see(topicButton(doomed)).count(0);
});
