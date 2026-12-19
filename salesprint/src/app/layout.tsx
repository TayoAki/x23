import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Salesprint: a sales system you can run",
  description: "Turn attention into warm leads, leads into sales, and every meeting into a repeatable process.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
