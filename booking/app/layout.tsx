import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "场地预约台",
  description: "多租户场地预约缺陷修复题",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
