import { describe, expect, it } from "vitest";
import { validateCatalog } from "../../scripts/i18n/catalog-contract";

describe("message catalog contracts", () => {
  const english = {
    callbacks: {
      count: "{count, plural, one {# callback} other {# callbacks}}",
      link: "Read <link>{name}</link>",
      status: "{state, select, active {Active} other {Unknown}}",
    },
  };
  it("accepts locale-specific plural forms with the same arguments and tags", () => {
    expect(
      validateCatalog(english, {
        callbacks: {
          count: "{count, plural, other {# 个回调}}",
          link: "查看<link>{name}</link>",
          status: "{state, select, active {启用} other {未知}}",
        },
      }),
    ).toEqual([]);
  });
  it("rejects plural offsets and selector changes", () => {
    expect(
      validateCatalog(
        { m: "{count, plural, offset:1 =0 {None} other {#}}" },
        { m: "{count, plural, other {#}}" },
      ),
    ).toHaveLength(1);
    expect(() => validateCatalog({ m: "Hello" }, { m: " " })).toThrow(
      "Empty message",
    );
  });
  it("rejects missing, extra, invalid and incompatible messages", () => {
    expect(
      validateCatalog(english, {
        callbacks: {
          count: "{total}",
          link: "<other>{name}</other>",
          status: "{state, select, disabled {停用} other {未知}}",
          extra: "额外",
        },
      }),
    ).toHaveLength(4);
    expect(
      validateCatalog(english, {
        callbacks: { count: "{count, plural, one {x}}" },
      }),
    ).toHaveLength(3);
  });
});
