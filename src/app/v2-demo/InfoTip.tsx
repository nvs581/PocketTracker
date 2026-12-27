"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

const CLOSE_OTHERS = "buta:tooltip-open";
const GAP = 10;
const WIDTH = 280;

/** Customer-facing help, positioned above scrollable cards and dialogs. */
export default function InfoTip({ text, label = "About this section" }: { text: string; label?: string }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const tooltip = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<React.CSSProperties>({ visibility: "hidden" });

  const show = useCallback(() => {
    document.dispatchEvent(new CustomEvent(CLOSE_OTHERS, { detail: id }));
    setOpen(true);
  }, [id]);

  const place = useCallback(() => {
    if (!trigger.current || !tooltip.current) return;
    const bounds = trigger.current.getBoundingClientRect();
    const tip = tooltip.current.getBoundingClientRect();
    const width = Math.min(WIDTH, window.innerWidth - 2 * GAP);
    const height = tip.height;
    const below = window.innerHeight - bounds.bottom - GAP;
    const above = bounds.top - GAP;
    const top = below >= height || below >= above
      ? Math.min(window.innerHeight - height - GAP, bounds.bottom + GAP)
      : Math.max(GAP, bounds.top - height - GAP);
    const theme = trigger.current.closest(".buta-v2");
    const css = theme ? getComputedStyle(theme) : null;
    setPosition({
      position: "fixed",
      zIndex: 2000,
      width,
      maxWidth: width,
      maxHeight: "calc(100dvh - 20px)",
      overflowY: "auto",
      left: Math.max(GAP, Math.min(bounds.left, window.innerWidth - width - GAP)),
      top: Math.max(GAP, top),
      background: css?.getPropertyValue("--surface-strong").trim() || "#1b282d",
      color: css?.getPropertyValue("--text").trim() || "#fff",
      borderColor: css?.getPropertyValue("--line").trim() || "#555",
      visibility: "visible",
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(place);
    const reposition = () => place();
    const onOther = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== id) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointer = (event: PointerEvent) => {
      if (!trigger.current?.contains(event.target as Node) && !tooltip.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener(CLOSE_OTHERS, onOther);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener(CLOSE_OTHERS, onOther);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, id, place]);

  return (
    <span className="buta-info" onMouseEnter={show} onMouseLeave={() => {
      // Hover opens help; moving the pointer away closes it unless keyboard focus remains.
      if (document.activeElement !== trigger.current) setOpen(false);
    }}>
      <button
        ref={trigger}
        type="button"
        className="buta-info-trigger"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onFocus={show}
        onBlur={() => setOpen(false)}
        onClick={show}
      >i</button>
      {open && typeof document !== "undefined" && createPortal(
        <span id={id} ref={tooltip} className="buta-info-tooltip" role="tooltip" style={position}>{text}</span>,
        document.body
      )}
    </span>
  );
}
