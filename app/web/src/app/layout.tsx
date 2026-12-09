import type { Metadata } from "next";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { AudioUnlock } from "@/components/AudioUnlock";
import { Footer } from "@/components/Footer";

export const metadata: Metadata = {
  title: "Ninety-Six — 5.000 từ, nói được 96% tiếng Anh",
  description:
    "Tài nguyên học tiếng Anh giao tiếp mở, không cần đăng nhập: 5.000 từ phổ biến nhất, luyện nói, IPA và tài nguyên thực tế.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <AudioUnlock />
        <Navbar />
        <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
