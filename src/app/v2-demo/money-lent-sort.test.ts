import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const readSource = (file: string) =>
  readFileSync(join(process.cwd(), "src/app/v2-demo", file), "utf8");

const rule = (css: string, selector: string) => {
  const start = css.indexOf(selector + "{");
  expect(start, `Missing CSS rule for ${selector}`).toBeGreaterThanOrEqual(0);
  return css.slice(start + selector.length + 1).split("}")[0];
};

const property = (declarations: string, name: string) => {
  const match = declarations.match(new RegExp(`(?:^|;)${name}:([^;]+)`));
  expect(match, `Missing ${name} declaration`).not.toBeNull();
  return match![1].trim();
};

const luminance = (hex: string) => {
  const channels = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const [r, g, b] = channels.map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  );
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
};

const contrast = (a: string, b: string) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

describe("Money Lent portfolio sort dropdown regression", () => {
  const css = readSource("money-lent-demo.css");

  it("uses a visible native select with a compact, non-intercepting chevron", () => {
    const component = readSource("MoneyLentDemo.tsx");
    const select = rule(css, ".buta-lent-sort select");
    expect(component).toContain('aria-label="Sort loans"');
    expect(component).toContain('<option value="balance">Highest balance</option>');
    expect(property(select, "appearance")).toBe("none");
    expect(select).not.toMatch(/(?:^|;)opacity:\s*0(?:;|$)/);
    expect(property(rule(css, ".buta-lent-sort svg"), "pointer-events")).toBe("none");
  });

  it("keeps every option legible in dark and light modes", () => {
    const dark = rule(css, ".buta-lent-sort select option");
    const light = rule(css, '.buta-v2[data-mode="light"] .buta-lent-sort select option');
    for (const declarations of [dark, light]) {
      expect(contrast(property(declarations, "color"), property(declarations, "background"))).toBeGreaterThanOrEqual(4.5);
    }
    expect(property(rule(css, ".buta-lent-sort select"), "color-scheme")).toBe("dark");
    expect(property(rule(css, '.buta-v2[data-mode="light"] .buta-lent-sort select'), "color-scheme")).toBe("light");
  });
});
