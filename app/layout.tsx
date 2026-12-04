import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { RecordingProvider } from "@/lib/recording-context";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Vinxa — Browser Meeting Recorder",
  description:
    "No bot joins your call. Vinxa listens through your browser and writes the notes as you talk.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full bg-page text-ink font-sans flex flex-col">
        <RecordingProvider>{children}</RecordingProvider>
      </body>
    </html>
  );
}
