"use client";

import { useFormStatus } from "react-dom";
import Spinner from "./Spinner";

export default function SubmitButton({
  children,
  pendingText,
  className = "",
  disabled = false,
  ...rest
}: {
  children: React.ReactNode;
  pendingText?: string;
  className?: string;
  disabled?: boolean;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "type" | "disabled" | "className" | "children">) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={disabled || pending}
      className={`inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed ${className}`}
      {...rest}
    >
      {pending && <Spinner className="h-3.5 w-3.5" />}
      {pending && pendingText ? pendingText : children}
    </button>
  );
}
