"use client";

import { useEffect } from "react";

export function CoverParallax({ selector = ".group-takeover-cover img" }: { selector?: string }) {
  useEffect(() => {
    const image = document.querySelector<HTMLElement>(selector);
    const cover = image?.closest(".group-takeover-cover");
    if (!image || !cover) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const update = () => {
      const travel = Math.max(0, -cover.getBoundingClientRect().top);
      const shift = Math.min(travel * 0.18, 28);
      image.style.transform = `translate3d(0, ${shift}px, 0) scale(1.06)`;
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      image.style.transform = "";
    };
  }, [selector]);

  return null;
}
