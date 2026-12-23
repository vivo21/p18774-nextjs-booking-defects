import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "场地预约台",
  description: "多租户场地预约（题包内置演示界面）",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh">
      <body>{children}</body>
    </html>
  );
}
