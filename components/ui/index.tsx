"use client";

import Link from "next/link";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { useId } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const variants: Record<Variant, string> = {
  // One accent colour per screen, reserved for the main action (PRD 7.7, DESIGN.md).
  // Heavy caps on a solid pill: ink on a page, sun yellow on the table.
  primary:
    "bg-accent text-accent-ink font-heavy uppercase tracking-[0.06em] text-[0.8rem] shadow-[3px_3px_0_rgb(0_0_0/0.35)] hover:-translate-y-px hover:shadow-[4px_5px_0_rgb(0_0_0/0.35)] active:translate-y-0 active:shadow-none",
  secondary: "border-2 border-current/80 text-text font-semibold hover:bg-text/10",
  ghost: "text-muted underline decoration-current/40 underline-offset-4 hover:text-text",
  danger: "border-2 border-danger text-danger font-semibold hover:bg-danger/10",
};

export function Button({
  variant = "secondary",
  className = "",
  busy,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || busy}
      aria-busy={busy || undefined}
      className={`tap inline-flex items-center justify-center gap-2 rounded-full px-5 text-sm transition disabled:opacity-50 ${variants[variant]} ${className}`}
    >
      {busy ? <Spinner /> : null}
      {children}
    </button>
  );
}

export function ButtonLink({
  href,
  variant = "secondary",
  className = "",
  children,
}: {
  href: string;
  variant?: Variant;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={`tap inline-flex items-center justify-center gap-2 rounded-full px-5 text-sm transition ${variants[variant]} ${className}`}
    >
      {children}
    </Link>
  );
}

export function Field({
  label,
  hint,
  error,
  className = "",
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode; error?: string | null }) {
  const id = useId();
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || error ? `${id}-note` : undefined}
        {...input}
        className="tap rounded-xl border-2 border-text/70 bg-raised px-4 text-base text-[#1b1514] placeholder:text-[#1b1514]/50 focus:border-text focus:outline-none"
      />
      {error ? (
        <p id={`${id}-note`} role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-note`} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Spinner() {
  return (
    <span
      aria-hidden
      className="inline-block size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
    />
  );
}

export function Splash({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex flex-1 items-center justify-center p-10 text-muted" role="status">
      <Spinner />
      <span className="sr-only">{label}</span>
    </div>
  );
}

/** A page on the grainy table: a bold coloured sheet with big rounded corners. */
export function Screen({
  children,
  wide = false,
  paper = "var(--color-cream)",
  dark = false,
}: {
  children: ReactNode;
  wide?: boolean;
  paper?: string;
  dark?: boolean;
}) {
  return (
    <div className={`mx-auto flex w-full flex-1 flex-col px-3 py-4 sm:px-5 sm:py-10 ${wide ? "max-w-5xl" : "max-w-xl"}`}>
      <main
        className={`paper page flex flex-1 flex-col gap-8 px-6 py-10 sm:px-10 ${dark ? "paper-dark" : ""}`}
        style={{ ["--paper" as string]: paper }}
      >
        {children}
      </main>
    </div>
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border-2 border-line bg-surface p-5 ${className}`}>{children}</section>;
}

export function Notice({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "danger" | "ok" }) {
  const color = tone === "danger" ? "text-danger" : tone === "ok" ? "text-ok" : "text-muted";
  return (
    <p role={tone === "danger" ? "alert" : "status"} className={`text-sm ${color}`}>
      {children}
    </p>
  );
}
