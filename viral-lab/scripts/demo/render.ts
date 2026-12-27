/**
 * Genera el video de la demo desde cero: imagen dibujada por código y música sintetizada.
 * No usa material de terceros. Uso: npm run demo:render
 */
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { chromium } from "@playwright/test";

const FPS = 30, WORKERS = 4, RATE = 44_100;
const OUT = path.resolve("public/demo/video.mp4");
const run = promisify(execFile);
const dir = await fs.mkdtemp(path.join(os.tmpdir(), "viral-demo-"));

const browser = await chromium.launch();
const pages = await Promise.all(Array.from({ length: WORKERS }, async () => {
  const page = await browser.newPage({ viewport: { width: 720, height: 1280 } });
  await page.goto(pathToFileURL(path.resolve("scripts/demo/scene.html")).href);
  await page.evaluate(() => document.fonts.ready);
  return page;
}));
type Scene = Window & { DURATION: number; draw(t: number): void };
const duration = await pages[0].evaluate(() => (window as unknown as Scene).DURATION);
const total = Math.round(duration * FPS);
let next = 0;
await Promise.all(pages.map(async (page) => {
  for (let i = next++; i < total; i = next++) {
    await page.evaluate((t) => (window as unknown as Scene).draw(t), i / FPS);
    await page.screenshot({ path: path.join(dir, `${String(i).padStart(5, "0")}.jpg`), type: "jpeg", quality: 92 });
  }
}));
await browser.close();

await fs.writeFile(path.join(dir, "music.wav"), wav(music(duration)));
await fs.mkdir(path.dirname(OUT), { recursive: true });
await run("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(dir, "%05d.jpg"), "-i", path.join(dir, "music.wav"),
  "-c:v", "libx264", "-preset", "slow", "-crf", "23", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", "-shortest", OUT]);
await fs.rm(dir, { recursive: true, force: true });
console.log(`${OUT}: ${(((await fs.stat(OUT)).size) / 1024).toFixed(0)} KB, ${duration} s`);

/** Marimba, bajo y bombo a 112 bpm. Se corta en la tercera parte y vuelve con el cierre. */
function music(seconds: number): Float32Array {
  const out = new Float32Array(Math.round(seconds * RATE));
  const beat = 60 / 112;
  const silent = (t: number) => t > 10.4 && t < 15.35;
  const add = (start: number, length: number, f: (t: number) => number) => {
    if (silent(start)) return;
    const from = Math.round(start * RATE);
    for (let i = 0; i < length * RATE && from + i < out.length; i++) out[from + i] += f(i / RATE);
  };
  const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
  const chords = [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]];
  const pattern = [0, 2, 1, 3, 2, 1, 3, 0];
  for (let step = 0; step * beat / 2 < seconds; step++) {
    const t = step * beat / 2, chord = chords[Math.floor(step / 8) % 4];
    const f = hz(chord[pattern[step % 8]] + 12);
    add(t, 0.5, (x) => Math.exp(-x * 9) * 0.26 * (Math.sin(2 * Math.PI * f * x) + 0.35 * Math.sin(2 * Math.PI * f * 4 * x) * Math.exp(-x * 24)));
    if (step % 2 === 0) add(t, 0.3, (x) => Math.exp(-x * 14) * 0.5 * Math.sin(2 * Math.PI * (48 * x + 9 * (1 - Math.exp(-x * 34)))));
    if (step % 4 === 0) { const b = hz(chord[0] - 24); add(t, beat * 1.8, (x) => Math.exp(-x * 2.4) * 0.3 * Math.sin(2 * Math.PI * b * x)); }
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  return out.map((v) => (v / peak) * 0.72);
}

function wav(samples: Float32Array): Buffer {
  const data = Buffer.alloc(44 + samples.length * 2);
  data.write("RIFF", 0); data.writeUInt32LE(36 + samples.length * 2, 4); data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22); data.writeUInt32LE(RATE, 24);
  data.writeUInt32LE(RATE * 2, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34); data.write("data", 36); data.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => data.writeInt16LE(Math.round(v * 32_767), 44 + i * 2));
  return data;
}
