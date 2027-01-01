// Authoring only. Run with Node, Playwright Chromium and ffmpeg installed.
// Every size, including the two iOS Now Playing loops, uses the same curves.
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";

function draw({ w, h = w, dark = false, adaptive = false, mono = false, rounded = false, t = 0 }) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d");
  const scale = w / (adaptive ? 768 : 512);
  c.translate(w / 2, h / 2);
  c.scale(scale, scale);
  c.translate(-256, -256);
  if (rounded) {
    c.beginPath();
    c.roundRect(0, 0, 512, 115);
    c.clip();
  }
  const gradient = (x, y, u, v, ...colors) => {
    const g = c.createLinearGradient(x, y, u, v);
    colors.forEach((s, i) => g.addColorStop(i / (colors.length - 1), s));
    return g;
  };
  if (!adaptive) {
    c.fillStyle = dark
      ? gradient(100, 0, 350, 502, "#253349", "#131f35", "#0d1528")
      : gradient(60, 0, 280, 512, "#fffcf6", "#fcf5ec", "#f5e5dd");
    c.fillRect(-256, -256, 1024, 1024);
  }
  function move(path, phase) {
    const delta = 15 * (Math.sin(t + phase) - Math.sin(phase));
    const rise = 6 * (Math.cos(t + phase) - Math.cos(phase));
    return path.map((n, i) => (i === 2 || i === 4 ? n + delta : i === 3 || i === 5 ? n + rise : n));
  }
  function stroke(p, color, width, alpha) {
    c.globalAlpha = alpha;
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke(p);
    c.globalAlpha = 1;
  }
  function cloth(a, b, color, n, alpha) {
    const p = new Path2D();
    p.moveTo(a[0], a[1]);
    p.bezierCurveTo(...a.slice(2));
    p.lineTo(b[6], b[7]);
    p.bezierCurveTo(b[4], b[5], b[2], b[3], b[0], b[1]);
    p.closePath();
    c.fillStyle = color;
    c.fill(p, "evenodd");
    if (mono) return;
    for (let k = 1; k < n; k++) {
      const strand = new Path2D();
      const row = a.map((v, i) => v + ((b[i] - v) * k) / n);
      strand.moveTo(row[0], row[1]);
      strand.bezierCurveTo(...row.slice(2));
      stroke(strand, "#6e153f", 2.4, 0.12);
      stroke(strand, "#fffada", 1.5, alpha * (0.8 + 0.2 * Math.cos((k / n) * 2 * Math.PI)));
    }
    stroke(p, "#fff6dc", 0.95, 0.36);
  }
  function band(a, color) {
    const p = new Path2D();
    p.moveTo(a[0], a[1]);
    p.bezierCurveTo(...a.slice(2));
    p.lineTo(520, 768);
    p.lineTo(-8, 768);
    p.closePath();
    c.fillStyle = color;
    c.fill(p);
    return p;
  }
  const upper = move([-8, 157, 205, 340, 238, -24, 520, 123], 0);
  const edge = move([-8, 324, 174, 443, 206, 95, 520, 284], 1.3);
  const crest = move([-8, 310, 173, 501, 258, 42, 520, 224], 2.1);
  const lower = move([-8, 422, 238, 262, 304, 557, 520, 379], 3.1);
  if (mono) {
    cloth(
      upper,
      upper.map((v, i) => (i % 2 ? v + 74 : v)),
      "white",
      0,
      1,
    );
    band(crest, "white");
  } else {
    band(upper, gradient(10, 223, 494, 252, "#902875", "#da3264", "#ff7749"));
    cloth(
      upper,
      edge,
      gradient(17, 240, 470, 113, "#a04ca9", "#f65475", "#ff905c", "#ffc677"),
      23,
      0.4,
    );
    const tail = band(
      crest,
      gradient(27, 370, 482, 290, "#652995", "#a90d52", "#ed3050", "#fe8048"),
    );
    cloth(
      crest,
      lower,
      gradient(9, 384, 420, 229, "#703eae", "#ec3a78", "#ff5366", "#ff9754"),
      25,
      0.35,
    );
    c.fillStyle = gradient(295, 312, 268, 526, "#84123500", "#6b064446", "#5616437e");
    c.fill(tail);
  }
  if (adaptive) {
    // Continue both edges under the launcher mask and parallax overscan.
    c.resetTransform();
    const inset = w / 6;
    c.drawImage(canvas, inset, 0, 1, h, 0, 0, inset, h);
    c.drawImage(canvas, w - inset - 1, 0, 1, h, w - inset, 0, inset, h);
  }
  return h > w ? canvas.toDataURL("image/jpeg", 0.98) : canvas.toDataURL();
}

const browser = await chromium.launch();
const page = await browser.newPage();
const directory = "modules/breathly-session/ios/";
async function render(opts) {
  const url = await page.evaluate(draw, opts);
  return Buffer.from(url.split(",")[1], "base64");
}
try {
  for (const [path, opts] of [
    ["assets/icon.png", { w: 1024 }],
    ["assets/icon-dark.png", { w: 1024, dark: true }],
    ["assets/android-adaptive-icon-foreground.png", { w: 1536, adaptive: true }],
    ["assets/android-adaptive-icon-monochrome.png", { w: 1536, adaptive: true, mono: true }],
    ["assets/favicon.png", { w: 48 }],
    [".github/icon-rounded.png", { w: 200, rounded: true }],
  ]) {
    const png = await render(opts);
    if (opts.w === 1024) {
      execFileSync(
        "ffmpeg",
        ["-loglevel", "error", "-y", "-i", "pipe:0", "-pix_fmt", "rgb24", path],
        { input: png },
      );
    } else await writeFile(path, png);
  }
  if (!process.argv.includes("--icons-only")) {
    const output = (name, filter) => [
      "-vf",
      filter + ",scale=out_color_matrix=bt709,format=yuv420p",
      "-an",
      "-colorspace",
      "bt709",
      "-color_primaries",
      "bt709",
      "-color_trc",
      "bt709",
      "-c:v",
      "libx264",
      "-preset",
      "fast",
      "-threads",
      "3",
      "-crf",
      "15",
      "-movflags",
      "+faststart",
      directory + name + ".mp4",
    ];
    const codec = spawn(
      "ffmpeg",
      [
        "-v",
        "error",
        "-y",
        "-f",
        "image2pipe",
        "-framerate",
        "60",
        "-vcodec",
        "mjpeg",
        "-i",
        "pipe:0",
        ...output("waves", "crop=960:960"),
        ...output("waves-tall", "null"),
      ],
      { stdio: ["pipe", "ignore", "inherit"] },
    );
    const done = once(codec, "close");
    const frames = 14 * 60;
    try {
      for (let i = 0; i < frames; i++) {
        const data = await render({ w: 960, h: 1280, t: (2 * Math.PI * i) / frames });
        if (!codec.stdin.write(data)) await once(codec.stdin, "drain");
      }
    } finally {
      codec.stdin.end();
    }
    if ((await done)[0] !== 0) throw Error("Encoding Tide failed");
    for (const name of ["waves", "waves-tall"]) {
      execFileSync("ffmpeg", [
        "-v",
        "error",
        "-y",
        "-i",
        directory + name + ".mp4",
        "-frames:v",
        "1",
        "-q:v",
        "2",
        directory + name + ".jpg",
      ]);
    }
  }
} finally {
  await browser.close();
}
