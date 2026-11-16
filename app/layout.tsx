import type { Metadata } from "next";
import "./globals.css";
import AuthProvider from '@/app/components/AuthProvider'

const SITE_NAME = "TutorConnect Gambia";
const SITE_TITLE = "TutorConnect Gambia — Find Tutors Across The Gambia";
const SITE_DESCRIPTION =
  "Compare tutors across The Gambia by subject, area, price, availability, and review level.";

export const metadata: Metadata = {
  // Lets every page give link-preview images and canonical URLs as short paths.
  metadataBase: new URL(
    (process.env.NEXT_PUBLIC_SITE_URL || "https://tutorconnectgambia.com").replace(/\/$/, "")
  ),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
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
