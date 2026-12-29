import type { Metadata, Viewport } from "next";
import "@fontsource-variable/manrope";
import "@fontsource-variable/newsreader";
import "./globals.css";
import { Providers } from "@/components/providers";
import { APP_NAME, BRAND_NAME, REGION_NAME } from "@/lib/constants";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  title: {
    default: `${APP_NAME} — Doctor & Clinic Registry`,
    template: `%s · ${BRAND_NAME}`,
  },
  description:
    `The official, verified directory of licensed doctors and healthcare facilities in the ${REGION_NAME}. Find trusted care, verify credentials and manage registrations.`,
  applicationName: APP_NAME,
  keywords: ["doctors", "clinics", "health registry", "verified physicians", REGION_NAME, "Togdheer", "Sool", "Sanaag"],
  openGraph: {
    title: `${APP_NAME} — ${REGION_NAME}`,
    description: "Find verified doctors and licensed clinics across the region.",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#0C372E",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <a
          href="#main"
          className="sr-only z-[100] rounded-lg bg-brand-900 px-4 py-2 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Skip to main content
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
