import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("V2 themed dialogs", () => {
  it("does not use browser-native alert, confirm or prompt dialogs", () => {
    const directory = new URL(".", import.meta.url);
    const offenders = readdirSync(directory)
      .filter((file) => file.endsWith(".tsx"))
      .flatMap((file) => {
        const contents = readFileSync(new URL(file, directory), "utf8");
        return contents.split("\n").flatMap((line, index) =>
          /\b(?:window\.)?(?:alert|confirm|prompt)\s*\(/.test(line)
            ? [`${file}:${index + 1}`]
            : []);
      });
    expect(offenders).toEqual([]);
  });
});
