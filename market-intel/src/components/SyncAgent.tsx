"use client";

import { useEffect } from "react";
import { startAutoBackup } from "@/lib/sync";

/** Mounted once in the root layout: debounced automatic backup while backup is enabled. */
export function SyncAgent() {
  useEffect(() => startAutoBackup(), []);
  return null;
}
