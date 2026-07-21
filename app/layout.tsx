import type { Metadata } from "next";
import { headers } from "next/headers";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const imageUrl = `${protocol}://${host}/og-canvases.png`;

  return {
    title: "Lattice — Connected notes and canvases",
    description: "A local-first workspace for connected notes, canvases, pages, drawings, and source material.",
    icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
    openGraph: {
      title: "Lattice",
      description: "Connected notes and canvases. Clear paths.",
      type: "website",
      images: [{ url: imageUrl, width: 1731, height: 909, alt: "Lattice connected notes and canvases workspace" }],
    },
    twitter: {
      card: "summary_large_image",
      title: "Lattice",
      description: "Connected notes and canvases. Clear paths.",
      images: [imageUrl],
    },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable}`}>{children}</body>
    </html>
  );
}
