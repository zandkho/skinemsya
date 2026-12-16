import "./globals.css";
export const metadata = {
  title: "Скинемся — общие расходы",
  description: "Разделите расходы на поездку, ужин или вечеринку и узнайте, кто кому сколько должен.",
  icons: { icon: "/favicon.svg" },
  referrer: "no-referrer",
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
