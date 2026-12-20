import React, { Children } from "react";
import { act, render, waitFor } from "@testing-library/react";
import { usePathname } from "next/navigation";
import Layout from "@/app/[lang]/layout";
import { SideAdComponent } from "../AdComponent";
import MobileAdComponent from "@/app/_ads/MobileAdComponent";
import MobileFooterAd from "../MobileFooterAd";

jest.mock("next/navigation", () => ({ usePathname: jest.fn() }));

describe("mobile ad placement", () => {
  beforeEach(() => {
    usePathname.mockReset();
  });

  it.each([
    ["/zh/tools", false],
    ["/zh/games", false],
    ["/zh/tools/imagecompress", false],
    ["/zh/tools/awards", false],
    ["/zh/tools/chartrace/dynamic/demo", false],
    ["/zh/blog", true],
  ])("shows a footer ad on %s: %s", (pathname, expected) => {
    usePathname.mockReturnValue(pathname);
    const { container } = render(<MobileFooterAd />);
    expect(Boolean(container.querySelector("[data-mobile-ad]"))).toBe(expected);
  });
});

describe("ad script loading", () => {
  it.each([
    ["starts on desktop", 1366, false],
    ["crosses the desktop breakpoint without scrolling", 390, false],
    ["reuses a pending mobile download", 390, true],
  ])("loads one SDK when the page %s", async (_, initialWidth, mobilePending) => {
    const layout = await Layout({ params: { lang: "en" } });
    const loader = Children.toArray(layout.props.children)
      .flatMap(section => Children.toArray(section.props.children))
      .find(element => element.props?.id === "check-device-and-load-ads");
    expect(loader.props.strategy).toBe("lazyOnload");

    const width = window.innerWidth;
    const run = () => {
      const script = document.createElement("script");
      script.textContent = loader.props.children;
      document.head.appendChild(script);
      script.remove();
    };
    const ads = () => document.querySelectorAll('script[src*="adsbygoogle.js"]');
    try {
      window.innerWidth = initialWidth;
      run();
      expect(ads()).toHaveLength(initialWidth >= 768 ? 1 : 0);
      if (initialWidth < 768) {
        window.innerWidth = 767;
        window.dispatchEvent(new Event("resize"));
        expect(ads()).toHaveLength(0);
      }
      const pending = document.createElement("script");
      if (mobilePending) {
        pending.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=mobile";
        document.head.appendChild(pending);
      }
      // The layout script runs only once, even across repeated resizes.
      window.innerWidth = 768;
      window.dispatchEvent(new Event("resize"));
      expect(ads()).toHaveLength(1);
      const sdk = ads()[0];
      if (mobilePending) expect(sdk).toBe(pending);
      else {
        expect(sdk.crossOrigin).toBe("anonymous");
        expect(sdk.async).toBe(true);
      }
      for (const size of [1366, 390, 768]) {
        window.innerWidth = size;
        window.dispatchEvent(new Event("resize"));
      }
      expect(ads()).toHaveLength(1);
      expect(ads()[0]).toBe(sdk);
      run();
      expect(ads()).toHaveLength(1);
    } finally {
      window.innerWidth = width;
      ads().forEach(script => script.remove());
    }
  });

  it("keeps the desktop rectangle ad markup", () => {
    jest.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ width: 320 });
    const { container } = render(<SideAdComponent format="rectangle" />);
    const ad = container.querySelector("ins.adsbygoogle");

    expect(ad).toHaveAttribute("data-ad-format", "rectangle");
    expect(ad).toHaveAttribute("data-full-width-responsive", "false");
    expect(ad.parentElement).toHaveClass("overflow-hidden", "min-h-[250px]");
    jest.restoreAllMocks();
    delete window.adsbygoogle;
  });

  it("removes a hidden desktop slot before mobile ads load", () => {
    jest.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ width: 0 });
    const { container } = render(<SideAdComponent format="rectangle" />);

    expect(container.querySelector("ins.adsbygoogle")).toBeNull();
    jest.restoreAllMocks();
  });

  it("does not initialize a mobile slot while its desktop layout is hidden", () => {
    let notifyIntersection;
    global.IntersectionObserver = class {
      constructor(callback) { notifyIntersection = callback; }
      observe() {}
      disconnect() {}
    };
    jest.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ width: 0 });
    const { container } = render(<MobileAdComponent className="md:hidden" />);

    act(() => notifyIntersection([{ isIntersecting: true }]));
    expect(container.querySelector("ins.adsbygoogle")).toBeNull();
    expect(document.querySelectorAll('script[src*="adsbygoogle.js"]')).toHaveLength(0);

    jest.restoreAllMocks();
    delete global.IntersectionObserver;
  });

  it("waits for both proximity and page load, then loads the script once", async () => {
    const readyState = jest.spyOn(document, "readyState", "get").mockReturnValue("interactive");
    const observers = [];
    global.IntersectionObserver = class {
      constructor(callback) {
        this.callback = callback;
        observers.push(this);
      }
      observe() {}
      disconnect() {}
    };
    jest.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ width: 320 });
    window.adsbygoogle = [];

    render(
      <>
        <MobileAdComponent />
        <MobileAdComponent />
      </>
    );

    expect(document.querySelectorAll('script[src*="adsbygoogle.js"]')).toHaveLength(0);
    expect(document.querySelectorAll("[data-mobile-ad] ins")).toHaveLength(0);

    act(() => {
      observers.forEach((observer) => observer.callback([{ isIntersecting: true }]));
    });

    act(() => window.dispatchEvent(new Event("resize")));
    expect(document.querySelectorAll("[data-mobile-ad] ins")).toHaveLength(2);
    expect(document.querySelectorAll('script[src*="adsbygoogle.js"]')).toHaveLength(0);

    readyState.mockReturnValue("complete");
    act(() => window.dispatchEvent(new Event("load")));
    const scripts = document.querySelectorAll('script[src*="adsbygoogle.js"]');
    expect(scripts).toHaveLength(1);

    act(() => {
      scripts[0].dispatchEvent(new Event("load"));
    });
    await waitFor(() => expect(window.adsbygoogle).toHaveLength(2));

    act(() => {
      document.querySelector("[data-mobile-ad] ins").setAttribute("data-ad-status", "unfilled");
    });
    await waitFor(() => expect(document.querySelectorAll("[data-mobile-ad]")).toHaveLength(1));

    delete window.adsbygoogle;
    scripts[0].remove();
    jest.restoreAllMocks();
    delete global.IntersectionObserver;
  });
});
