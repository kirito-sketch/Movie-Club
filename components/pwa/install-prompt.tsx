"use client";

import { useEffect, useState } from "react";
import { APP_NAME } from "@/lib/config";
import { Button } from "@/components/ui";
import { clearInstallEvent, getInstallEvent, onInstallEvent } from "./service-worker";

const DISMISSED = "mc-install-dismissed";

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/**
 * Install to home screen (PRD 7.1, 8.1). Shown once after joining; on iPhone it keeps
 * coming back until the app is installed, because Safari can clear a site's data after
 * about a week without a visit, which would sign the member out.
 */
export function InstallPrompt({ firstTime = false }: { firstTime?: boolean }) {
  const [mode, setMode] = useState<"hidden" | "button" | "ios">("hidden");

  useEffect(() => {
    if (isStandalone()) return;
    const decide = () => {
      if (isIos()) return setMode("ios");
      const dismissed = localStorage.getItem(DISMISSED) === "1";
      if (getInstallEvent() && (firstTime || !dismissed)) setMode("button");
      else setMode("hidden");
    };
    decide();
    return onInstallEvent(decide);
  }, [firstTime]);

  if (mode === "hidden") return null;

  return (
    <aside className="flex flex-col gap-3 rounded-2xl border-[2.5px] border-dashed border-text/60 p-5" aria-label="Install the app">
      <p className="text-lg font-extrabold">Put {APP_NAME} on your home screen</p>
      {mode === "ios" ? (
        <p className="text-sm text-muted">
          Tap the Share button in Safari, then <strong className="text-text">Add to Home Screen</strong>. This keeps you
          signed in and lets the app send you reminders.
        </p>
      ) : (
        <p className="text-sm text-muted">It opens full screen, like an app, and can send you reminders.</p>
      )}
      <div className="flex gap-2">
        {mode === "button" ? (
          <Button
            variant="primary"
            onClick={async () => {
              const e = getInstallEvent();
              if (!e) return;
              await e.prompt();
              await e.userChoice;
              clearInstallEvent();
              setMode("hidden");
            }}
          >
            Install
          </Button>
        ) : null}
        <Button
          variant="ghost"
          onClick={() => {
            localStorage.setItem(DISMISSED, "1");
            setMode("hidden");
          }}
        >
          Not now
        </Button>
      </div>
    </aside>
  );
}
