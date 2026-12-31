import { useEffect, useRef, useState } from "react";
import { useTheme } from "../../context/ThemeContext";
import { DAY_COLORS, getStarField, NIGHT_COLORS, sizeCanvas } from "./starField";
import "./starField.css";

function paintSky(canvas, isDark) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];
  const { width, height, scale } = sizeCanvas(canvas);
  ctx.scale(scale, scale);
  const glints = [];
  for (const star of getStarField(width, height)) {
    const x = (star.x + 0.5) * width;
    const y = (star.y + 0.5) * height;
    const { brightness } = star;
    const color = (isDark ? NIGHT_COLORS : DAY_COLORS)[star.color];
    const radius = isDark ? 0.4 + brightness * 0.62 : 0.45 + brightness * 0.82;
    ctx.globalAlpha = isDark ? 0.24 + brightness * 0.56 : 0.18 + brightness * 0.54;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    if (brightness < 0.97) continue;
    if (!isDark) glints.push(star);
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 14);
    glow.addColorStop(0, "#ffffff");
    glow.addColorStop(0.15, color + (isDark ? "70" : "50"));
    glow.addColorStop(1, color + "00");
    ctx.fillStyle = glow;
    ctx.fillRect(x - 14, y - 14, 28, 28);
    if (!isDark) continue;
    ctx.fillStyle = "#ffffffaa";
    ctx.fillRect(x - 4, y - 0.35, 8, 0.7);
    ctx.fillRect(x - 0.35, y - 5, 0.7, 10);
  }
  return glints;
}

export default function ThemeStars() {
  const { isDark } = useTheme();
  const sky = useRef(null);
  const [glints, setGlints] = useState([]);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setGlints(paintSky(entry.target, isDark)));
    observer.observe(sky.current);
    return () => observer.disconnect();
  }, [isDark]);

  return (
    <div className="theme-sky" aria-hidden="true">
      <canvas ref={sky} className="theme-stars" />
      {!isDark && glints.map((star, index) => (
        <span key={index} className="day-glint" style={{
          left: (star.x + 0.5) * 100 + "%",
          top: (star.y + 0.5) * 100 + "%",
          color: DAY_COLORS[star.color],
          width: 11 + index % 7 + "px",
          animationDelay: -(index * 1.73) + "s",
          animationDuration: 3.2 + (index % 5) * 0.6 + "s",
        }} />
      ))}
    </div>
  );
}
