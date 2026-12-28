import { readFileSync } from "node:fs";
import { describe, expect, it } from "bun:test";
import { APP_BACKGROUND } from "./app-colors";

const css = readFileSync("src/styles.css", "utf8");
const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));

describe("page background colour", () => {
  it("is the same in the stylesheet, the browser bar and the manifest", () => {
    expect(css.match(/--app-bg:\s*([^;]+);/)?.[1]).toBe(APP_BACKGROUND);
    expect(manifest.theme_color).toBe(APP_BACKGROUND);
    expect(manifest.background_color).toBe(APP_BACKGROUND);
  });

  it("is defined once and used by html, body and every page shell", () => {
    expect(css.match(/--app-bg:/g)).toHaveLength(1);
    expect(css.match(/--ov-bg:\s*([^;]+);/g)?.every((line) => line.includes("var(--app-bg)"))).toBe(true);
    expect(css).toMatch(/--background:\s*var\(--app-bg\);/);
    expect(css).toMatch(/color-scheme:\s*dark;/);
  });

  it("has no blue-tinted surface left in the stylesheet", () => {
    expect(css).not.toMatch(/oklch\([0-9.]+ 0\.0[0-9]+ (250|285)\)/);
  });
});
