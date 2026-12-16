import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Squadra | Campeonatos de futebol feminino",
  description:
    "Organize campeonatos do primeiro apito à final. Menos improviso nos bastidores, mais foco dentro de campo.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Commissioner:wght@400;500;600;700&family=Hubot+Sans:wght@600;700;800&family=Red+Hat+Mono:wght@500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
