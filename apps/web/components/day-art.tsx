"use client";

import { useEffect, useState } from "react";

const DAY_STILLS = ["/days/0.jpg", "/days/1.jpg", "/days/2.jpg", "/days/3.jpg", "/days/4.jpg", "/days/5.jpg", "/days/6.jpg"];
const DAY_CLIPS = ["/days/0.mp4", "/days/1.mp4", "/days/2.mp4", "/days/3.mp4", "/days/4.mp4", "/days/5.mp4", "/days/6.mp4"];
const DAY_WHITE = ["/days/0-white.png", "/days/1-white.png", "/days/2-white.png", "/days/3-white.png", "/days/4-white.png", "/days/5-white.png", "/days/6-white.png"];

export function DayArt({ weekday, size = 88, compact = false, fill = false, inverted = false }: { weekday: number; size?: number; inverted?: boolean; compact?: boolean; fill?: boolean }) {
  const [reduce, setReduce] = useState(false);
  const still = inverted ? (DAY_WHITE[weekday] ?? DAY_WHITE[3]) : (DAY_STILLS[weekday] ?? DAY_STILLS[3]);
  const clip = DAY_CLIPS[weekday] ?? DAY_CLIPS[3];
  const className = fill ? "day-art fill" : compact ? `day-art compact${inverted ? " inverted" : ""}` : `day-art${inverted ? " inverted" : ""}`;

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduce(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  if (inverted || compact || reduce) {
    return <img className={className} src={still} alt="" width={size} height={size} />;
  }

  return (
    <video
      className={className}
      src={clip}
      poster={still}
      autoPlay
      muted
      loop
      playsInline
      width={size}
      height={size}
      aria-hidden="true"
    />
  );
}
