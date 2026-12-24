const DAY_IMAGES = ["/days/0.jpg", "/days/1.jpg", "/days/2.jpg", "/days/3.jpg", "/days/4.jpg", "/days/5.jpg", "/days/6.jpg"];

export function DayArt({ weekday, size = 88, compact = false, fill = false }: { weekday: number; size?: number; inverted?: boolean; compact?: boolean; fill?: boolean }) {
  const src = DAY_IMAGES[weekday] ?? DAY_IMAGES[3];
  const className = fill ? "day-art fill" : compact ? "day-art compact" : "day-art";
  return <img className={className} src={src} alt="" width={size} height={size} />;
}
