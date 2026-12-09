import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { LiveMarketProvider } from "@/hooks/useLiveMarket";
import { AlertToaster } from "@/components/AlertToaster";
import { BottomNav } from "@/components/BottomNav";
import { SyncAgent } from "@/components/SyncAgent";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";

export const metadata: Metadata = {
  title: "מודיעין שוק וקריפטו",
  description: "מעקב אחר קריפטו, מניות ותחומים: מחירים חיים, גרפים, חדשות, סיכומי יוטיוב ותרחישים, בעברית פשוטה.",
  manifest: "/manifest.json",
  applicationName: "מודיעין שוק",
  appleWebApp: { capable: true, title: "מודיעין שוק", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0B0F17",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="he" dir="rtl">
      <body className="min-h-dvh antialiased">
        <LiveMarketProvider>
          <div className="mx-auto w-full max-w-xl px-3 pb-28">{children}</div>
          <AlertToaster />
          <BottomNav />
          <SyncAgent />
        </LiveMarketProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
