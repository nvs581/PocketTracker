"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

type ConfirmOptions = {
  title?: string;
  confirmLabel?: string;
  destructive?: boolean;
};

type PromptOptions = {
  title?: string;
  label?: string;
  confirmLabel?: string;
};

type DialogRequest =
  | { kind: "confirm"; message: string; options: ConfirmOptions; resolve: (accepted: boolean) => void }
  | { kind: "prompt"; message: string; initialValue: string; options: PromptOptions; resolve: (value: string | null) => void };

type DialogActions = {
  confirm: (message: string, options?: ConfirmOptions) => Promise<boolean>;
  prompt: (message: string, initialValue?: string, options?: PromptOptions) => Promise<string | null>;
};

const DialogContext = createContext<DialogActions | null>(null);

export function useV2Dialog(): DialogActions {
  const actions = useContext(DialogContext);
  if (!actions) throw new Error("useV2Dialog must be used inside V2DialogProvider");
  return actions;
}

/** One theme-aware, accessible dialog for all V2 confirmations and text prompts. */
export default function V2DialogProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<DialogRequest | null>(null);
  const [inputValue, setInputValue] = useState("");
  const activeRef = useRef<DialogRequest | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const confirm = useCallback<DialogActions["confirm"]>((message, options = {}) => new Promise((resolve) => {
    if (activeRef.current) { resolve(false); return; }
    const next: DialogRequest = { kind: "confirm", message, options: { ...options, destructive: options.destructive ?? /delete|remove|permanent/i.test(message) }, resolve };
    activeRef.current = next;
    setRequest(next);
  }), []);

  const prompt = useCallback<DialogActions["prompt"]>((message, initialValue = "", options = {}) => new Promise((resolve) => {
    if (activeRef.current) { resolve(null); return; }
    const next: DialogRequest = { kind: "prompt", message, initialValue, options, resolve };
    activeRef.current = next;
    setInputValue(initialValue);
    setRequest(next);
  }), []);

  const actions = useMemo(() => ({ confirm, prompt }), [confirm, prompt]);

  const finish = (accepted: boolean) => {
    const current = activeRef.current;
    if (!current) return;
    activeRef.current = null;
    dialogRef.current?.close();
    setRequest(null);
    if (current.kind === "confirm") current.resolve(accepted);
    else current.resolve(accepted ? inputValue : null);
  };

  useEffect(() => {
    const element = dialogRef.current;
    if (request && element && !element.open) element.showModal();
  }, [request]);

  useEffect(() => () => {
    const current = activeRef.current;
    activeRef.current = null;
    if (current?.kind === "confirm") current.resolve(false);
    else if (current?.kind === "prompt") current.resolve(null);
  }, []);

  return (
    <DialogContext.Provider value={actions}>
      {children}
      <dialog
        ref={dialogRef}
        className="buta-confirm-dialog"
        role={request?.kind === "confirm" ? "alertdialog" : "dialog"}
        aria-modal="true"
        aria-labelledby="buta-confirm-title"
        aria-describedby="buta-confirm-message"
        onCancel={(event) => { event.preventDefault(); finish(false); }}
      >
        {request && <form onSubmit={(event) => { event.preventDefault(); finish(true); }}>
          <h2 id="buta-confirm-title">{request.options.title ?? (request.kind === "confirm" ? "Confirm action" : "Enter a value")}</h2>
          <p id="buta-confirm-message">{request.message}</p>
          {request.kind === "prompt" && <label className="buta-confirm-field">
            {request.options.label ?? "Value"}
            <input
              autoFocus
              type="text"
              inputMode="decimal"
              value={inputValue}
              onChange={(event) => setInputValue(event.target.value)}
            />
          </label>}
          <div className="buta-confirm-actions">
            <button type="button" className="buta-confirm-cancel" autoFocus={request.kind === "confirm"} onClick={() => finish(false)}>Cancel</button>
            <button type="submit" className={"buta-confirm-accept" + (request.kind === "confirm" && request.options.destructive ? " is-danger" : "")}>
              {request.options.confirmLabel ?? (request.kind === "confirm" ? "Confirm" : "Continue")}
            </button>
          </div>
        </form>}
      </dialog>
    </DialogContext.Provider>
  );
}
