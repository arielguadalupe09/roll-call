import type { Metadata } from "next";
import { Lora, Inter } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "./_components/toast";
import { ConfirmProvider } from "./_components/confirm-provider";
import { getSchoolPalette } from "@/lib/school-palette";
import { paletteCss, resolvePalette } from "@/lib/palettes";

// Printed documents only (font-serif); the app itself is all Inter.
const lora = Lora({
  variable: "--font-serif-src",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const inter = Inter({
  variable: "--font-sans-src",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "GAINS",
  description: "QR attendance for the classroom.",
  // The teacher app's install / home-screen icon is Tarsi, the mascot: the
  // icons are files (app/icon.png, apple-icon.png, favicon.ico; setting
  // `icons` here would hide them). The student portal sets its own manifest
  // in app/student/layout.tsx.
  manifest: "/teacher-manifest.webmanifest",
  appleWebApp: { capable: true, title: "GAINS" },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // The school's palette (Admin -> Appearance) over the navy/gold defaults
  // in globals.css. Empty for the default palette.
  const schoolCss = paletteCss(resolvePalette(await getSchoolPalette()));
  return (
    <html
      lang="en"
      className={`${lora.variable} ${inter.variable} h-full antialiased`}
    >
      {schoolCss && (
        <head>
          <style id="school-palette" dangerouslySetInnerHTML={{ __html: schoolCss }} />
        </head>
      )}
      <body className="h-full flex flex-col bg-paper text-ink font-sans">
        <ConfirmProvider>
          <ToastProvider>{children}</ToastProvider>
        </ConfirmProvider>
      </body>
    </html>
  );
}
