import { LanguageProvider } from "@/lib/language";
import { getLanguage } from "@/lib/languageServer";
import type { Metadata } from "next";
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

  return (
    <html lang={language} translate="no">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="preconnect" href="https://cdn.jsdelivr.net" />
        <link
          href="https://fonts.googleapis.com/css2?family=El+Messiri:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <link
          rel="stylesheet"
          type="text/css"
          href="https://cdn.jsdelivr.net/gh/moonspam/NanumSquare@2.0/nanumsquare.css"
        />
        <meta name="google-site-verification" content="FKvLF5e5idYyu5isHgBO7ie1PUPm4uGklpLCCpV6z3Q" />
        <meta name="naver-site-verification" content="3d65343f49b45e75cb45a504e891369ccf306bc3" />
      </head>
      <body>
        <LanguageProvider value={language}>
        <Header {...headerSession} />
        <main>{children}</main>
        <Footer />
        </LanguageProvider>
      </body>
    </html>
  );
}
