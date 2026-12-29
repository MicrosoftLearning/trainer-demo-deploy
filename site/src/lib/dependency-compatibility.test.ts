import { describe, expect, test } from "vitest";
import { parse, stringify } from "css-what";
import { optimize } from "svgo";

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
});
