"use client";

import { useEffect } from "react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();

/** The browser's install prompt, captured early (it can fire before any screen mounts). */
export function getInstallEvent() {
  return deferred;
}
export function onInstallEvent(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function clearInstallEvent() {
  deferred = null;
  listeners.forEach((fn) => fn());
}

export function ServiceWorker() {
  useEffect(() => {
    const capture = (e: Event) => {
      e.preventDefault();
      deferred = e as InstallEvent;
      listeners.forEach((fn) => fn());
    };
    window.addEventListener("beforeinstallprompt", capture);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    return () => window.removeEventListener("beforeinstallprompt", capture);
  }, []);
  return null;
}
