import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { ThemeRegistry, ClusterProvider, QueryProvider, ThemeScript } from "@/shared";
import { Box } from "@mui/material";
import "./globals.css";

const jakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Portlight - Kubernetes Operations Console",
  description: "High-performance standalone Kubernetes cluster management & operations dashboard",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${jakartaSans.variable} ${jetbrainsMono.variable}`}>
      <head>
        <ThemeScript />
        <script
          dangerouslySetInnerHTML={{
            __html: `window.__ENV__ = { NEXT_PUBLIC_BACKEND_URL: "${process.env.NEXT_PUBLIC_BACKEND_URL || 'PLACEHOLDER_NEXT_PUBLIC_BACKEND_URL'}" };`,
          }}
        />
      </head>
      <body suppressHydrationWarning>
        <QueryProvider>
          <ThemeRegistry>
            <ClusterProvider>
              <Box
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  height: '100vh',
                  width: '100vw',
                  overflow: 'hidden',
                  bgcolor: 'background.default',
                }}
              >
                <Box component="main" sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                  {children}
                </Box>
              </Box>
            </ClusterProvider>
          </ThemeRegistry>
        </QueryProvider>
      </body>
    </html>
  );
}
