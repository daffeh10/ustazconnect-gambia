import type { Metadata } from "next";
import "./globals.css";
import AuthProvider from '@/app/components/AuthProvider'
import { getSiteUrl, SITE_DESCRIPTION, SITE_NAME } from '@/lib/seo'

// Brand first, so a search for the name matches the start of the title.
const SITE_TITLE = "TutorConnect Gambia | Find Trusted Tutors in The Gambia";

export const metadata: Metadata = {
  // Lets every page give link-preview images and canonical URLs as short paths.
  metadataBase: new URL(getSiteUrl()),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  // The search-result icon and the home-screen icon. Google wants a square of at
  // least 48px; /favicon.ico in app/ is picked up automatically as well.
  icons: {
    icon: [{ url: "/icon.png", type: "image/png", sizes: "512x512" }],
    apple: [{ url: "/apple-icon.png", sizes: "180x180" }],
  },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "en_GM",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ["/opengraph-image"],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  verification: {
    google: "6g7oSE7QXZmdFaiOLNNq4ZVEoh2ez9SLce46rVkLt_k",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning className="antialiased">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
