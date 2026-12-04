"use client";

import { motion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * A sheet: a page that slides up over the table (full height on phones, centred on wider
 * screens). Escape and the backdrop close it; focus returns to whatever opened it.
 */
export function Sheet({
  title,
  onClose,
  children,
  footer,
  paper = "var(--color-cream)",
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  paper?: string;
  wide?: boolean;
}) {
  const opener = useRef<Element | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    opener.current = document.activeElement;
    heading.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      // A nested dialog (the add-a-film sheet) handles its own Escape.
      if (e.key === "Escape" && document.querySelectorAll('[aria-modal="true"]').length <= 1) onClose();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, [onClose]);

  // Into <body>: a page (.paper) isolates its stacking, which would put the sheet under the nav.
  return createPortal(
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/70 sm:items-center sm:p-6" onClick={onClose}>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: "easeOut" }}
        onClick={(e) => e.stopPropagation()}
        className={`paper flex max-h-[100dvh] min-h-[60dvh] w-full flex-col overflow-hidden rounded-t-[var(--radius-page)] sm:page sm:max-h-[min(52rem,92dvh)] sm:min-h-0 sm:rounded-[var(--radius-page)] ${wide ? "sm:max-w-3xl" : "sm:max-w-xl"}`}
        style={{ ["--paper" as string]: paper }}
      >
        <header className="flex items-center justify-between gap-3 px-6 pb-3 pt-5">
          <h2 ref={heading} tabIndex={-1} className="font-display text-3xl uppercase leading-none focus:outline-none">
            {title}
          </h2>
          <button type="button" onClick={onClose} className="tap rounded-full px-3 font-hand text-2xl font-semibold text-muted hover:text-text">
            Close
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-6 pb-6">{children}</div>
        {footer ? <footer className="flex flex-wrap items-center gap-3 border-t-2 border-text/80 px-6 py-4">{footer}</footer> : null}
      </motion.div>
    </div>,
    document.body,
  );
}
