"use client";

import { useEffect } from "react";
import { startAutoBackup } from "@/lib/sync";
import { verifyPushSubscription } from "@/lib/pushClient";

/** Mounted once in the root layout: debounced automatic backup, and a check that phone alerts are still registered. */
export function SyncAgent() {
  useEffect(() => startAutoBackup(), []);
  useEffect(() => {
    void verifyPushSubscription();
  }, []);
  return null;
}
