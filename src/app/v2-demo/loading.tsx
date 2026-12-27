"use client";

import { useEffect, useState } from "react";
import { LoadingSkeleton } from "./V2UiStates";
import "./demo.css";

export default function V2DemoLoading() {
  const [delayed, setDelayed] = useState(false);
  useEffect(() => {
    const timeout = window.setTimeout(() => setDelayed(true), 5000);
    return () => window.clearTimeout(timeout);
  }, []);

  return (
    <main className="buta-v2" data-mode="dark" style={{ minHeight: "100vh", padding: "clamp(24px, 5vw, 64px)" }}>
      <LoadingSkeleton label="Loading Project BuTA V2 preview" />
      {delayed && <p className="buta-state-banner" role="status">
        This is taking longer than expected. Check your network connection or retry loading the page.
        Progress percentages are not available for this request.
      </p>}
    </main>
  );
}
