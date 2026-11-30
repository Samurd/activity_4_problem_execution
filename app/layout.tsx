import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Estiba · Gestión de inventario",
  description: "Controla tus existencias y consulta el historial de entradas y salidas de tu almacén.",
  icons: { icon: "/estiba.svg" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
