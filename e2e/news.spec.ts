import { byCss, byRole, byText, ensure, first, nth, test, within } from "@igor-ganov/e2e-toolkit";
import { LABELS, NEWS_CARDS, SEEDED_TOPICS, topicButton } from "./locators.js";
import { openApp, startAccount } from "./support/account.js";
import { queueJobs, runCron } from "./support/jobs.js";
import { JOBS } from "./support/requests.js";

test("the news is a feed of cards, and a card opens an article worth reading", async ({ app, api }) => {
  await app.clock.install();
  await openApp(app);
  await startAccount(app);
  await app.click(topicButton(SEEDED_TOPICS[0]));
  await queueJobs(app, (expecting) => expecting.click(byRole("button", { name: LABELS.gatherNews })), 1);
  await runCron(api, app);

  // Every item is a card with a picture: a real poster, or a drawn stand-in.
  const card = first(NEWS_CARDS);
  await app.expecting(JOBS).see(card).visible();
  const poster = within(card, byCss("ui-poster img"));
  await app.see(poster).property("complete", true);
  const width = await app.runOn(poster, (img) => Number(Reflect.get(img, "naturalWidth")));
  ensure.above(width, 0, "the poster's natural width");
  await app.see(within(nth(NEWS_CARDS, 1), byCss("ui-poster .placeholder"))).visible();

  const title = await app.read(within(card, byCss(".title")));
  await app.click(card);

  // The article is broken up for reading: the title, a subheading, the number that matters.
  await app.see(byRole("heading", { level: 1, name: title })).visible();
  await app.see(byRole("heading", { level: 2, name: LABELS.mockHeading })).visible();
  await app.see(byText(LABELS.mockFigure, { exact: true })).visible();
  await app.see(byRole("link", { name: new RegExp(LABELS.openSource) })).attr("target", "_blank");

  await app.click(byRole("button", { name: LABELS.back }));
  await app.see(card).visible();
});
