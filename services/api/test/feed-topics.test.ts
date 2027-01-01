import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createTestDatabase } from "./support/d1.js";

const MIGRATION = readFileSync(join(import.meta.dirname, "..", "migrations", "0010_owner_feed_topics.sql"), "utf8");
const MARKER = "topic_6c0ed593-1df9-4c3f-87af-6e0fe74b44c2";

const doc = (topics: Record<string, unknown>) => JSON.stringify({ version: 3, topics });

describe("owner feed topics migration (FD-9)", () => {
  it("adds the missing root topics to the owner's document only, once, keeping his own", () => {
    const db = createTestDatabase();
    db.sqlite.prepare("INSERT INTO accounts (id, created_at) VALUES ('other', '2026-01-01')").run();
    const insert = db.sqlite.prepare("INSERT INTO documents (account_id, revision, body, updated_at) VALUES (?, 5, ?, '2026-01-01')");
    insert.run("acc", doc({ [MARKER]: { id: MARKER, parentId: null, title: "AI" }, g: { id: "g", parentId: null, title: "Генуя" } }));
    insert.run("other", doc({ x: { id: "x", parentId: null, title: "X" } }));

    db.sqlite.exec(MIGRATION);
    db.sqlite.exec(MIGRATION);

    const read = (id: string) => db.sqlite.prepare("SELECT revision, body FROM documents WHERE account_id = ?").get(id) as { revision: number; body: string };
    const owner = read("acc");
    const topics = Object.values(JSON.parse(owner.body).topics) as { title: string; feed?: string }[];
    const titles = topics.map((t) => t.title);
    expect(titles.filter((t) => t === "Генуя")).toHaveLength(1);
    expect(titles).toEqual(expect.arrayContaining(["AI", "Политика", "Война в Украине", "Психология", "Кибербезопасность"]));
    expect(topics).toHaveLength(2 + 12);
    expect(topics.find((t) => t.title === "Психология")?.feed).toBe("learning");
    expect(owner.revision).toBe(5 + 12);
    expect(read("other")).toMatchObject({ revision: 5 });
  });
});
