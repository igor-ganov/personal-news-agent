import { byCss, byLabel, byRole, byText, ensure, first, test, within, withText } from "@igor-ganov/e2e-toolkit";
import { FEED_COMPILATION, FEED_LEARNING_CARDS, FEED_NEWS_CARDS, LABELS, SEEDED_TOPICS } from "./locators.js";
import { openApp, signUp } from "./support/account.js";
import { actAsCoworker } from "./support/coworker.js";
import { FEED, FEED_REFRESH, SIGN_IN } from "./support/requests.js";

const status = (text: string | RegExp) => withText(byRole("status"), text);
const kindChip = (name: string) => byRole("button", { name, exact: true });

test("the app opens on one feed the coworker builds: news and learning mixed, filters in the address", async ({ app, api }) => {
  await openApp(app);
  await signUp(app);

  // The profile reached the server, which ordered the first run; nothing is built yet.
  const loading = app.expecting(...SIGN_IN, FEED);
  await loading.see(status(LABELS.feedOrdered)).visible();
  await loading.see(withText(byRole("status"), LABELS.feedNeverBuilt)).visible();
  await app.see(byRole("button", { name: LABELS.refresh })).attr("aria-disabled", "true");

  // The coworker comes round, takes the job and hands back a feed that passes the server's rules.
  await actAsCoworker(api, app);
  await app.reload();
  const feed = app.expecting(...SIGN_IN, FEED);
  await feed.see(first(FEED_NEWS_CARDS)).visible();
  await app.see(status(new RegExp(`^${LABELS.feedUpdated} `))).visible();

  // One feed: every topic's news, with learning between them, each learning card saying so.
  await app.see(FEED_NEWS_CARDS).count(SEEDED_TOPICS.length);
  await app.see(FEED_LEARNING_CARDS).count(3);
  await app.see(within(FEED_COMPILATION, byText(new RegExp(`^${LABELS.learningBadge}.*${LABELS.compilationBadge}$`)))).visible();
  // Two news, then one learning item.
  const titles = await app.peek.texts(byCss("pna-home-feed a.card .title"));
  ensure.match(titles[0] ?? "", /^Новость: /, "the first card");
  ensure.match(titles[1] ?? "", /^Новость: /, "the second card");
  ensure.match(titles[2] ?? "", /^(Урок|Подборка): /, "the third card");

  // A filter is a place: it changes the address and survives a reload.
  await feed.click(kindChip(LABELS.learningKind));
  await app.url(/#\/feed\/learning\/all\/all$/);
  await feed.see(FEED_NEWS_CARDS).count(0);
  await app.see(FEED_LEARNING_CARDS).count(3);
  await app.reload();
  await app.expecting(...SIGN_IN, FEED).see(FEED_LEARNING_CARDS).count(3);
  await app.see(kindChip(LABELS.learningKind)).attr("aria-pressed", "true");

  // A compilation opens in the reader with its sources and what it teaches; Back returns to the same filter.
  await app.click(FEED_COMPILATION);
  await app.url(/#\/f\//);
  await app.see(byRole("heading", { level: 1, name: /^Подборка: / })).visible();
  await app.see(within(byRole("region", { name: LABELS.compilationSources }), byRole("link"))).count(2);
  await app.see(byText(new RegExp(`^${LABELS.teaches}:`))).visible();
  await app.click(byRole("button", { name: LABELS.back }));
  await app.url(/#\/feed\/learning\/all\/all$/);
  await app.see(FEED_COMPILATION).visible();

  // One topic, from a date: both go into the address too.
  await app.click(byText(LABELS.filters, { exact: true }));
  await feed.select(byLabel(LABELS.topicFilter), SEEDED_TOPICS[1]);
  await app.url(/#\/feed\/learning\/[^/]+\/all$/);
  await feed.fill(byLabel(LABELS.sinceFilter), "2026-12-28");
  await app.url(/#\/feed\/learning\/[^/]+\/2026-12-28$/);
  await feed.click(byRole("button", { name: LABELS.resetTopicAndDate }));
  await app.url(/#\/feed\/learning\/all\/all$/);
  await feed.click(kindChip(LABELS.allKinds));
  await app.url(/#\/$/);
  await feed.see(FEED_NEWS_CARDS).count(SEEDED_TOPICS.length);

  // «Обновить» orders a run at once; the coworker takes it on its next round.
  await app.expecting(FEED_REFRESH).click(byRole("button", { name: LABELS.refresh }));
  await app.see(status(LABELS.feedOrdered)).visible();
  await app.see(byRole("button", { name: LABELS.refresh })).attr("aria-disabled", "true");
});
