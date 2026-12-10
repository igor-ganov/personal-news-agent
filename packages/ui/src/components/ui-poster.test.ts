import { afterEach, describe, expect, it } from "vitest";
import { mount, query, unmountAll } from "../testing/dom.js";
import { UiPoster } from "./ui-poster.js";

afterEach(unmountAll);

const poster = async (props: Partial<UiPoster>): Promise<UiPoster> => {
  const element = new UiPoster();
  Object.assign(element, props);
  return mount(element);
};

describe("ui-poster", () => {
  it("shows the picture lazily and without telling the host where it is shown", async () => {
    const element = await poster({ src: "https://cdn.example.org/a.jpg", label: "Example" });
    const img = query<HTMLImageElement>(element, "img");
    expect(img?.getAttribute("src")).toBe("https://cdn.example.org/a.jpg");
    expect(img?.getAttribute("loading")).toBe("lazy");
    expect(img?.getAttribute("referrerpolicy")).toBe("no-referrer");
    // The title next to it already says what the picture is about.
    expect(img?.getAttribute("alt")).toBe("");
  });

  it("draws a placeholder with the source name when there is no picture", async () => {
    const element = await poster({ src: "", label: "Example" });
    expect(query(element, "img")).toBeNull();
    expect(query(element, ".placeholder")?.textContent).toContain("Example");
  });

  it("falls back to the placeholder when the picture does not load", async () => {
    const element = await poster({ src: "https://cdn.example.org/broken.jpg", label: "Example" });
    query(element, "img")?.dispatchEvent(new Event("error"));
    await element.updateComplete;
    expect(query(element, "img")).toBeNull();
    expect(query(element, ".placeholder")).not.toBeNull();
  });

  it("tries again when it is given another picture", async () => {
    const element = await poster({ src: "https://cdn.example.org/broken.jpg", label: "Example" });
    query(element, "img")?.dispatchEvent(new Event("error"));
    element.src = "https://cdn.example.org/next.jpg";
    await element.updateComplete;
    expect(query(element, "img")?.getAttribute("src")).toBe("https://cdn.example.org/next.jpg");
  });
});
