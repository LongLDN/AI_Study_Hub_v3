export const NIGHT_COLORS = ["#9694ff", "#96ddff", "#ffe9cd"];
export const DAY_COLORS = ["#ee9b30", "#9473ee", "#ef81a7"];

// The moving particles and every page background share the same resting positions.
// Normalized coordinates keep each star in place when the viewport changes size.
const stars = [];

export function getStarField(width, height) {
  const count = Math.min(3200, Math.round(450 + width * height / 560));
  while (stars.length < count) {
    stars.push({
      x: Math.random() - 0.5,
      y: Math.random() - 0.5,
      brightness: Math.random() ** 2,
      color: stars.length % 3,
    });
  }
  return stars.slice(0, count);
}

export function sizeCanvas(canvas) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  // Limit the backing buffer on high-DPI and ultrawide displays.
  const scale = Math.min(window.devicePixelRatio, 2, Math.sqrt(2800000 / (width * height)));
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  return { width, height, scale };
}
