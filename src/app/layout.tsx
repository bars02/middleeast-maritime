import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SilkRoute Maritime · بوابة التجارة والملاحة بين الشرق الأوسط والصين",
  description:
    "منصة التجارة العالمية والملاحة البحرية بين الشرق الأوسط والصين.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl">
      <body>
        <header className="top" dir="rtl">
          <div className="brand">
            <span className="brand-mark">⚓</span>
            SilkRoute Maritime
            <span className="brand-tag">
              بوابة التجارة والملاحة · الشرق الأوسط والصين
            </span>
          </div>
        </header>
        <main className="wrap">{children}</main>
        <footer>
          SilkRoute Maritime Logistics · بوابة التجارة والنقل البحري بين الشرق
          الأوسط والصين
        </footer>
      </body>
    </html>
  );
}
