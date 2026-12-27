import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Video vertical sintético con hechos conocidos:
 *  - cortes en 2, 5, 8 y 10 s, final en 14 s
 *  - voz (sintetizada) entre 0 y ~4,5 s, silencio entre 5 y 8 s, tono entre 8 y 14 s
 *  - imagen congelada entre 5 y 8 s
 */
export const FIXTURE = { duration: 14, cuts: [2, 5, 8, 10], silence: { start: 5, end: 8 } };

export function makeFixtureVideo(opts: { audio?: boolean; size?: string; name?: string } = {}): string {
  const { audio = true, size = "540x960", name = "fixture" } = opts;
  const out = path.join(os.tmpdir(), `viral-lab-${name}-${audio ? "a" : "n"}-${size}.mp4`);
  if (fs.existsSync(out)) return out;
  const scenes: [string, number][] = [
    [`testsrc2=s=${size}:r=30`, 2],
    [`color=c=0xE45D69:s=${size}:r=30,drawbox=x=100:y='300+80*sin(6*t)':w=300:h=200:color=white:t=fill`, 3],
    [`color=c=0x20A477:s=${size}:r=30`, 3],
    [`mandelbrot=s=${size}:r=30:start_scale=2`, 2],
    [`testsrc=s=${size}:r=30`, 4],
  ];
  const inputs = scenes.flatMap(([src, d]) => ["-f", "lavfi", "-t", String(d), "-i", src]);
  const n = scenes.length;
  const video = `${scenes.map((_, i) => `[${i}:v]format=yuv420p,setsar=1[v${i}]`).join(";")};${scenes.map((_, i) => `[v${i}]`).join("")}concat=n=${n}:v=1:a=0[v]`;
  const tts = "flite=text='This is the mistake that ruins your videos in the first three seconds. Look at this.':voice=slt";
  const audioInputs = audio ? ["-f", "lavfi", "-i", tts, "-f", "lavfi", "-t", "6", "-i", "sine=f=330:r=44100"] : [];
  const audioFilter = audio
    ? `;[${n}:a]aresample=44100,atrim=0:5,apad=whole_dur=8,atrim=0:8[s];[${n + 1}:a]aresample=44100,volume=0.4[m];[s][m]concat=n=2:v=0:a=1[a]`
    : "";
  const args = ["-hide_banner", "-loglevel", "error", "-y", ...inputs, ...audioInputs, "-filter_complex", video + audioFilter, "-map", "[v]"];
  if (audio) args.push("-map", "[a]", "-c:a", "aac");
  args.push("-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-t", "14", out);
  execFileSync("ffmpeg", args, { stdio: ["ignore", "ignore", "inherit"] });
  return out;
}
