import { describe, expect, test } from "vitest";
import { parse, stringify } from "css-what";
import { optimize } from "svgo";
import { Element, Text } from "domhandler";
import { appendChild, existsOne, getFeed, textContent } from "domutils";

describe("Selector dependency compatibility", () => {
  test("deep selectors round-trip without exposing CSS rule delimiters", () => {
    const nested = ":not(".repeat(10000) + "a" + ")".repeat(10000);
    expect(stringify(parse(nested))).toBe(nested);

    const escaped = String.raw`.scope\{\} body`;
    expect(stringify(parse(escaped))).toBe(escaped);
    expect(() => parse(".scope }body{color:red}x")).toThrow();
  });

  test("SVG optimization retains styles selected by nested combinators", () => {
    const result = optimize(
      '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10">' +
        "<style>g > rect.demo:not(.hidden){fill:#ff0000}</style>" +
        '<g><rect class="demo" width="20" height="10"/></g></svg>',
    );

    expect(result.data).toMatch(/(?:fill="|fill:)(?:red|#f00)/);
  });

  test("patched DOM traversal handles deep SVG trees without recursive stack exhaustion", () => {
    const root = new Element("svg", {});
    let parent = root;
    for (let index = 0; index < 20000; index++) {
      const child = new Element("g", {});
      appendChild(parent, child);
      parent = child;
    }
    appendChild(parent, new Text("demo"));
    expect(textContent(root)).toBe("demo");
    expect(existsOne((node) => node === parent, [root])).toBe(true);

    const rss = new Element("rss", {});
    const channel = new Element("channel", {});
    appendChild(rss, channel);
    parent = channel;
    for (let index = 0; index < 200; index++) {
      const item = new Element("item", {});
      appendChild(parent, item);
      parent = item;
    }
    appendChild(parent, new Element("media:content", { url: "demo" }));
    const feed = getFeed([rss]);
    expect(feed?.items).toHaveLength(1);
    expect(feed?.items[0].media).toHaveLength(1);
  });
});
