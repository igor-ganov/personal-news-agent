import type { RecapJobInput } from "@pna/agent";
import { recapYear, type FeedProfile, type FeedTopicProfile, type Instant, type RecapAngle } from "@pna/core";

/** One topic to recap and the side of it the recap looks at. */
export interface RecapTopic {
  readonly topic: FeedTopicProfile;
  readonly angle: RecapAngle;
}

/** What the planner knows about the account's recaps of the year. */
export interface RecapHistory {
  /** Topics whose recap of the year is written. */
  readonly done: ReadonlySet<string>;
  /** Topics whose recap job failed lately; they wait before the next try. */
  readonly failed: ReadonlySet<string>;
}

/** RC-2: the profile's roots in its order, news first; a root in both lists is one topic with both angles. */
export const recapTopics = (profile: FeedProfile): RecapTopic[] => {
  const learning = new Set(profile.learning.map((topic) => topic.id));
  const news = new Set(profile.news.map((topic) => topic.id));
  return [
    ...profile.news.map((topic) => ({ topic, angle: learning.has(topic.id) ? ("both" as const) : ("news" as const) })),
    ...profile.learning.filter((topic) => !news.has(topic.id)).map((topic) => ({ topic, angle: "learning" as const })),
  ];
};

/** RC-2: the next recap to write, or nothing when every topic has one (or waits after a failure). */
export const nextRecap = (profile: FeedProfile, history: RecapHistory, now: Instant): RecapJobInput | undefined => {
  const next = recapTopics(profile).find(({ topic }) => !history.done.has(topic.id) && !history.failed.has(topic.id));
  return next ? { year: recapYear(now), language: next.topic.language || "ru", angle: next.angle, topic: next.topic } : undefined;
};
