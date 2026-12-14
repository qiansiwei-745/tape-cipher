import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "磁带暗号 | 双人合作听音排号游戏",
  description:
    "双人在线合作听音复述排号游戏：传声员闭麦听原声后语音复述，调音师在匿名磁带池中试听排号，十轮揭晓默契指数。",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#F6F0E4",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen antialiased selection:bg-[#E85D2A] selection:text-white">
        {children}
      </body>
    </html>
  );
}
