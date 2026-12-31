import { DAY_COLORS, getStarField, NIGHT_COLORS, sizeCanvas } from "./starField";

const DURATION_MS = 1800;
const ARM_ANGLE = (2 * Math.PI) / 3;
const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => x * x * (3 - 2 * x);

// Reuse soft points of light. Stretching one along its orbit gives a luminous trail
// without calculating a shadow or gradient for every particle on every frame.
function makeLight(color, dark) {
  const light = document.createElement("canvas");
  light.width = light.height = 64;
  const ctx = light.getContext("2d");
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, dark ? "#fffdf3" : color);
  glow.addColorStop(0.17, color);
  glow.addColorStop(0.4, color + "65");
  glow.addColorStop(1, color + "00");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  return light;
}

function makeParticles(canvas) {
  return getStarField(canvas.clientWidth, canvas.clientHeight).map(star => ({
    ...star,
    delay: Math.random() * 0.22,
    travel: 0.55 + Math.random() * 0.21,
    size: 2.6 + star.brightness * 3.8,
    shift: 0.28 + Math.random() * 0.38,
  }));
}

export function animateEclipse(sun, dark) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!sun || reducedMotion.matches) return;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  canvas.className = "eclipse-transition";
  canvas.setAttribute("aria-hidden", "true");
  // The navbar's backdrop filter would otherwise constrain a fixed canvas.
  document.body.append(canvas);

  const returning = !dark;
  const warm = DAY_COLORS.map(color => makeLight(color, dark));
  const cool = (dark ? NIGHT_COLORS : ["#7261ef", "#468de7", "#ae6bdc"])
    .map(color => makeLight(color, dark));
  const [initial, final] = dark ? [warm, cool] : [cool, warm];
  const particles = makeParticles(canvas);
  let scale, originX, originY, dx, dy, rim, frame;

  function resize() {
    const { width, height, scale: pixelScale } = sizeCanvas(canvas);
    scale = pixelScale;
    const rect = sun.getBoundingClientRect();
    originX = rect.left + rect.width / 2;
    originY = rect.top + rect.height / 2;
    dx = width / 2 - originX;
    dy = height / 2 - originY;
    rim = rect.width / 2;
    for (const star of particles) {
      const x = star.x * width;
      const y = star.y * height;
      star.distance = Math.hypot(x, y);
      star.angle = Math.atan2(y, x);
      star.bend = (star.angle - Math.round(star.angle / ARM_ANGLE) * ARM_ANGLE) * 0.88;
      // Bend and spin together trace one complete turn.
      star.spin = 2 * Math.PI - star.bend;
    }
  }

  function stop() {
    if (!canvas.isConnected) return;
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", resize);
    reducedMotion.removeEventListener("change", stop);
    canvas.remove();
    canvas.width = 0;
    particles.length = 0;
  }

  const start = performance.now();
  function draw(now) {
    const time = (now - start) / DURATION_MS;
    if (time >= 1) return stop();
    const fade = smooth(clamp((1 - time) / 0.28));
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const star of particles) {
      const progress = clamp((time - star.delay) / star.travel);
      const t = returning ? 1 - progress : progress;
      if (!t) continue;
      const spread = smooth(t);
      const spin = star.spin;
      const angle = star.angle - star.bend * (1 - spread) - spin * (1 - t) ** 2;
      const radius = rim + (star.distance - rim) * spread;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const x = originX + dx * spread + radius * cos;
      const y = originY + dy * spread + radius * sin;

      // Use the tangent of the moving spiral for the length and direction of the streak.
      const speed = 6 * t * (1 - t);
      const radial = (star.distance - rim) * speed;
      const angular = radius * (star.bend * speed + 2 * spin * (1 - t));
      const vx = dx * speed + radial * cos - angular * sin;
      const vy = dy * speed + radial * sin + angular * cos;
      const velocity = Math.hypot(vx, vy);
      const length = star.size + Math.min(56, velocity * 0.019);
      const a = velocity ? vx / velocity * scale : scale;
      const b = velocity ? vy / velocity * scale : 0;
      const intensity = smooth(clamp(t / 0.2));
      ctx.globalAlpha = intensity * fade * (0.9 - 0.29 * spread);
      ctx.setTransform(a, b, -b, a, x * scale, y * scale);
      const palette = progress < star.shift ? initial : final;
      ctx.drawImage(palette[star.color], -length / 2, -star.size / 2, length, star.size);
    }
    frame = requestAnimationFrame(draw);
  }

  resize();
  window.addEventListener("resize", resize);
  reducedMotion.addEventListener("change", stop);
  frame = requestAnimationFrame(draw);
  return stop;
}
