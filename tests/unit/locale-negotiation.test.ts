import { describe, expect, it } from "vitest";
import { negotiateLocale } from "@/i18n/locales";

describe("browser language negotiation", () => {
  it("prioritizes a supported preference and ignores invalid values", () => {
    expect(negotiateLocale("zh-CN", "en-US")).toBe("en-US");
    expect(negotiateLocale("en-US", "zh-CN")).toBe("zh-CN");
    expect(negotiateLocale("zh-CN", "invalid")).toBe("zh-CN");
  });

  it.each([
    [null, "en-US"],
    ["zh-Hant-TW,zh;q=0.8,en;q=0.6", "zh-CN"],
    ["en-GB,zh;q=0.5", "en-US"],
    ["fr,zh-CN;q=0.9,en;q=0.7", "zh-CN"],
    ["zh;q=0,en;q=0.5", "en-US"],
    ["*", "en-US"],
  ])("resolves %s to %s", (header, expected) => {
    expect(negotiateLocale(header)).toBe(expected);
  });
});
