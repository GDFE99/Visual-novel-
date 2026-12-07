import "./globals.css";
import type { ReactNode } from "react";

export const metadata = { title: "Estudio Viñeta" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bangers&family=Comic+Neue:wght@400;700&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  );
}
