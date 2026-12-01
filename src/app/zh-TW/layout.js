import "@/app/globals.css";
import "@fortawesome/fontawesome-svg-core/styles.css";
import Navigation from "@/app/components/Navigation";

export default function Layout({ children }) {
  return (
    <html lang="zh-TW">
      <body className="flex min-h-screen flex-col">
        <Navigation lang="zh-TW" />
        <main className="container mx-auto mt-6 flex-grow px-2 sm:px-4">{children}</main>
      </body>
    </html>
  );
}
