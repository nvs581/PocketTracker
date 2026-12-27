"use client";

import "./demo.css";

export default function V2DemoError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="buta-v2" data-mode="dark" style={{ minHeight: "100vh", padding: "clamp(24px, 5vw, 64px)" }}>
      <section className="buta-empty-state" role="alert">
        <h1>Unable to display this preview</h1>
        <p>Something prevented the V2 interface from rendering. Existing browser records have not been intentionally changed.</p>
        <p>Try loading this section again. If it still fails, reload the preview and check whether browser storage is available.</p>
        <button type="button" onClick={reset}>Try again</button>
      </section>
    </main>
  );
}
