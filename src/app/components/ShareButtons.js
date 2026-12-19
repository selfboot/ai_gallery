'use client';

import Script from 'next/script';
import { usePathname } from 'next/navigation';

export default function ShareButtons() {
  const pathname = usePathname();

  return (
    <div className="a2a_kit a2a_kit_size_24 a2a_default_style flex min-h-6 min-w-[136px] items-center gap-1">
      <Script
        key={pathname}
        src="https://static.addtoany.com/menu/page.js"
        strategy="lazyOnload"
        onReady={() => window.a2a?.init_all()}
      />
      <a className="a2a_dd inline-flex h-6 w-6 shrink-0" href="https://www.addtoany.com/share"></a>
      <a className="a2a_button_twitter inline-flex h-6 w-6 shrink-0"></a>
      <a className="a2a_button_wechat inline-flex h-6 w-6 shrink-0"></a>
      <a className="a2a_button_sina_weibo inline-flex h-6 w-6 shrink-0"></a>
      <a className="a2a_button_facebook inline-flex h-6 w-6 shrink-0"></a>
    </div>
  );
}
