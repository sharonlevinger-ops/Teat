"use client";

import { useEffect } from "react";
import { startAutoBackup } from "@/lib/sync";
import { verifyPushSubscription } from "@/lib/pushClient";
import { syncServerAlerts } from "@/lib/alertSetup";
import { startEveningTrial } from "@/lib/eveningTrial";

/** Mounted once in the root layout: debounced automatic backup, and a check that phone alerts are still registered. */
export function SyncAgent() {
  useEffect(() => startAutoBackup(), []);
  useEffect(() => {
    void verifyPushSubscription().then(startEveningTrial);
    void syncServerAlerts();
    // Coming back to the app (e.g. after tapping a push): show what the server sent meanwhile.
    const onVis = () => {
      if (document.visibilityState === "visible") void syncServerAlerts();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);
  return null;
}
