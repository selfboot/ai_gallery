"use client";

export default function CoverImageWithFallback({ fallbackSrc, alt, ...props }) {
  function loadLocalImage(image) {
    if (image.getAttribute("src") === fallbackSrc) return;
    image.removeAttribute("srcset");
    image.setAttribute("src", fallbackSrc);
  }

  // eslint-disable-next-line @next/next/no-img-element -- COS supplies an optimized WebP srcset for this image.
  return <img {...props} alt={alt} onError={event => loadLocalImage(event.currentTarget)}
    ref={image => {
      // A lazy image can finish loading before React attaches its error handler.
      if (image?.complete && !image.naturalWidth) loadLocalImage(image);
    }} />;
}
