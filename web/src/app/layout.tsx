import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const onest = localFont({ src: "../fonts/onest.woff2", variable: "--font-onest", weight: "100 900" });

/** Used for figures in Photo Studio, Rescuers and Validation, so the front page does not wait for it. */
const jetbrains = localFont({ src: "../fonts/jetbrains-mono.woff2", variable: "--font-jetbrains", weight: "100 800", preload: false });

const title = "PawBoost Studio: help the pets who wait longest";
const description =
  "See which rescue pets in Malaysia are likely to wait longest for a home, and pay for their care. A demo for the PetFinder.my AI Fur Good hackathon.";

export const metadata: Metadata = {
  metadataBase: new URL("https://pawboost-studio.vercel.app"),
  title,
  description,
  openGraph: { title, description, images: ["/pets/pak-cik-bobo.jpg"] },
};

export const viewport: Viewport = { themeColor: "#FDF9F7" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${onest.variable} ${jetbrains.variable}`}>
      <body>{children}</body>
    </html>
  );
}
