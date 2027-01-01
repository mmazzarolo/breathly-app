import type { PatternSteps } from "@breathly/types/pattern-preset";

// Pure drawing math shared by the app and static renderers.
export const driftMs = 14000;
export const webRibbonColors = ["#8b76be", "#bf639e", "#e66170", "#f48c58", "#f2ac55"];
const radians = Math.PI / 180;

export function driftFrame(t: number) {
  const angle = 2 * Math.PI * t;
  const wave = Math.sin(angle);
  const ripple = Math.sin(2 * angle);
  const height = 1 + 0.022 * ripple;
  const tilt = Math.tan(1.05 * radians * wave);
  const twist = Math.tan((2.05 * wave + 1.4 * (1 - Math.cos(angle))) * radians);
  const shear = twist * height;
  return [tilt, shear, height + tilt * shear, 0.0125 * wave, 0.0072 * ripple];
}

const PI = Math.PI;
const nt = (x: number) => Math.round(x * 10) / 10;

// Both screens use the same two cubics per strand. Stroke one compound path
// so the gradient is painted once, including on the very first frame.
export function ribbonPath([a, b, c, d]: PatternSteps, sx: number, sy: number) {
  const pace = Math.tanh(Math.log((a + b + c + d) / 16000));
  const still = (b + d) / (a + b + c + d) - 0.5;
  const point = (x: number, y: number) => nt(x * sx) + " " + nt(200 + (y - 197) * sy);
  return Array.from({ length: 67 }, (_, i) => {
    const t = i / 66,
      h = Math.cos(t * PI) - 0.24;
    const x = 250 + 70 * (t - 0.5) + (60 * (a - c)) / (a + c),
      y = 199 + 78 * h;
    return (
      "M" +
      point(-45, 190 + 105 * h) +
      "C" +
      point(85, 32 + 211 * t + 35 * pace) +
      " " +
      point(109 + 140 * t + 70 * still, 464 - 270 * t) +
      " " +
      point(x, y) +
      "S" +
      point(355, 360 - 336 * t - 64 * still) +
      " " +
      point(467, 212 - 122 * h)
    );
  }).join("");
}
