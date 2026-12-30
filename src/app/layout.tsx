import { LanguageProvider } from "@/lib/language";
import { getLanguage } from "@/lib/languageServer";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { IDLE_COOKIE, readIdle } from "@/lib/idleSession";
import IdleSession from "@/components/IdleSession";
import AnalyticsChoice from "@/components/AnalyticsChoice";
import { analyticsLive } from "@/lib/analytics";
import Header from "@/components/sections/Header";
import Footer from "@/components/sections/Footer";
import { getHeaderSession } from "@/components/sections/Header/_server/getHeaderSession";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.iamtonywang.com"),
  title: {
    default: "TONY WANG",
    template: "%s | TONY WANG",
  },
  description: "Plant Cell Gene Protein Laboratory",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [headerSession, language] = await Promise.all([getHeaderSession(), getLanguage()]);
  const idle = headerSession.isLoggedIn ? readIdle((await cookies()).get(IDLE_COOKIE)?.value) : null;

  return (
    <html lang={language} translate="no">
      <head>
        <link rel="preload" href="/fonts/el-messiri-latin-v25.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <meta name="google-site-verification" content="FKvLF5e5idYyu5isHgBO7ie1PUPm4uGklpLCCpV6z3Q" />
        <meta name="naver-site-verification" content="3d65343f49b45e75cb45a504e891369ccf306bc3" />
      </head>
      <body>
        <IdleSession tag={idle?.tag ?? null} remaining={idle?.remaining ?? 0} />
        <LanguageProvider value={language}>
        <Header {...headerSession} />
        <main>{children}</main>
        <Footer />
        {analyticsLive() && <AnalyticsChoice />}
        </LanguageProvider>
      </body>
    </html>
  );
}
