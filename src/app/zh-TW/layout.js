import "@/app/globals.css";

export default function Layout({ children }) {
  return (
    <html lang="zh-TW">
      <body><main className="container mx-auto px-4 pt-6">{children}</main></body>
    </html>
  );
}
