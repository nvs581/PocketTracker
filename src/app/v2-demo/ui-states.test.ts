import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EmptyState, FieldError, LoadingSkeleton } from "./V2UiStates";

describe("V2 reusable application states", () => {
  it("distinguishes an empty view with an actionable explanation", () => {
    const html = renderToStaticMarkup(createElement(EmptyState, {
      title: "No matching expenses",
      description: "Clear your search to see saved expenses.",
      action: { label: "Clear search", onClick: () => {} },
    }));
    expect(html).toContain("No matching expenses");
    expect(html).toContain("Clear your search");
    expect(html).toContain("Clear search");
    expect(html).toContain('role="status"');
  });

  it("marks loading as busy without inventing a progress percentage", () => {
    const html = renderToStaticMarkup(createElement(LoadingSkeleton, {
      label: "Loading browser records",
    }));
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Loading browser records");
    expect(html).not.toContain("%");
  });

  it("connects inline validation text to a stable field ID", () => {
    const html = renderToStaticMarkup(createElement(FieldError, {
      id: "amount-help",
      message: "Enter an amount greater than zero.",
    }));
    expect(html).toContain('id="amount-help"');
    expect(html).toContain('role="alert"');
    expect(html).toContain("greater than zero");
  });

  it("renders no error when the field is valid", () => {
    expect(renderToStaticMarkup(createElement(FieldError, { id: "amount-help" }))).toBe("");
  });
});
