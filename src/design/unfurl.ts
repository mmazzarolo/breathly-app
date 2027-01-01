// Screen-space light, 512-unit coordinates. Match the Metal and Canvas renderers.
export const unfurlColors = {
  light: ["#7457b4", "#bc508f", "#ed4865", "#f87f50", "#f1a341"],
  dark: ["#a591ff", "#e790d7", "#ff8994", "#ffb382", "#ffe4aa"],
};

function smooth(x: number) {
  const v = Math.max(0, Math.min(1, x));
  return v * v * (3 - 2 * v);
}

export function unfurlPoint(q: number, drift: number, u: number, a: number) {
  const open = smooth(q / 0.99);
  const amplitude = ((9 + 26 * q) * u + 8 * open * (1 - u)) * (0.48 + 0.52 * smooth(q / 0.52));
  const angle = 0.19 + (1.38 - 0.63 * q) * (1 - u) - 0.52 * (1 - q) + 0.07 * drift;
  const r = 117 * open * (1 - u) + (98 + 94 * q) * u + amplitude * Math.cos(8 * (a - angle));
  return [
    256 + r * Math.cos(a) + (1 - u) * open * 6 * Math.sin(4 * a),
    256 + r * Math.sin(a),
  ] as const;
}

// Only the opening line and the web fallback need SVG path strings.
export function contour(q: number, drift: number, u: number) {
  const pts = Array.from({ length: 64 }, (_, i) => unfurlPoint(q, drift, u, (i * Math.PI) / 32));
  const half = (v: number, w: number) => Math.round((v + w) * 5) / 10;
  let d = "";
  for (let i = 0; i < 64; i++) {
    const [x, y] = pts[i]!,
      [a, b] = pts[(i + 1) % 64]!;
    if (!i) d = "M" + half(x, a) + " " + half(y, b);
    const [c, e] = pts[(i + 2) % 64]!;
    d +=
      "Q" +
      Math.round(a * 10) / 10 +
      " " +
      Math.round(b * 10) / 10 +
      " " +
      half(a, c) +
      " " +
      half(b, e);
  }
  return d + "Z";
}
