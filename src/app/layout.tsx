import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: "STANCO | General Staffing Management",
  description:
    "Manage every recruitment team and track every hiring activity — centralized staffing operations across clients, managers, recruiters, candidates, vendors, interviews, and daily reports.",
  openGraph: {
    title: "STANCO | General Staffing Management",
    description:
      "A STANCO Solutions App for high-velocity general staffing operations, CV sourcing, vendor management, and daily report verification.",
    type: "website",
  },
  icons: {
    icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23102840'/%3E%3Ccircle cx='18' cy='24' r='4' fill='%23FFCB05'/%3E%3Ccircle cx='32' cy='18' r='4.5' fill='%23FFCB05'/%3E%3Ccircle cx='46' cy='24' r='4' fill='%23FFCB05'/%3E%3Cpath d='M10 34c4 6 8 8 10 8 5 0 7-6 12-6s7 6 12 6c2 0 6-2 10-8' stroke='%23FFCB05' stroke-width='5' fill='none' stroke-linecap='round'/%3E%3C/svg%3E",
  },
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('stanco-theme');
    var dark = saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var root = document.documentElement;
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
    if (dark) root.classList.add('dark');
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Roboto:wght@300;400;500;700;900&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen bg-background text-foreground antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
