import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { MockGate } from "../components/MockGate";
import { SiteFooter } from "../components/SiteFooter";
import { SiteHeader } from "../components/SiteHeader";
import { WireTap } from "../components/WireTap";
import { CommerceProviderSwitch } from "../query/provider-context";
import "./globals.css";

export const metadata: Metadata = {
  title: "Headless Storefront Switchboard",
  description:
    "One storefront UI, two interchangeable commerce backends. A provider-neutral commerce contract with Zod-validated adapters, MSW fixtures and Playwright tests.",
  authors: [{ name: "Afshin Haghighatnia", url: "https://afshin.dev" }],
  icons: {
    icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='15' fill='%23c3913f'/%3E%3Cpath d='M6 19c3-4 6-4 10 0s7 4 10 0' stroke='%232e1d14' stroke-width='2.4' fill='none' stroke-linecap='round'/%3E%3C/svg%3E",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3ead7" },
    { media: "(prefers-color-scheme: dark)", color: "#1b130e" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,700;1,9..40,400&family=Playfair+Display:ital,wght@0,500;0,700;1,500&display=swap"
        />
      </head>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <CommerceProviderSwitch>
          <MockGate>
            <SiteHeader />
            <main id="main" className="site-main">
              {children}
            </main>
            <WireTap />
          </MockGate>
          <SiteFooter />
        </CommerceProviderSwitch>
      </body>
    </html>
  );
}
