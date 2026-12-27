import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** 75.4 → "1:15" */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const TZ = "America/Argentina/Buenos_Aires";
/** Zona horaria fija: el servidor y el navegador tienen que escribir lo mismo. */
export function shortDate(date: Date | string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }): string {
  return new Intl.DateTimeFormat("es-AR", { timeZone: TZ, ...opts }).format(new Date(date));
}
export const longDate = (date: Date | string) => shortDate(date, { day: "numeric", month: "long", year: "numeric" });
export const dateTime = (date: Date | string) => shortDate(date, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function timeAgo(date: Date | string, now = Date.now()): string {
  const min = Math.round((now - new Date(date).getTime()) / 60_000);
  if (min < 1) return "recién";
  if (min < 60) return `hace ${min} min`;
  if (min < 60 * 24) return `hace ${Math.round(min / 60)} h`;
  const days = Math.round(min / 1440);
  return days === 1 ? "ayer" : days < 30 ? `hace ${days} días` : shortDate(date);
}

export const number = (v: number, digits = 0) => v.toLocaleString("es-AR", { maximumFractionDigits: digits });
export const plural = (n: number, one: string, many: string) => `${number(n)} ${n === 1 ? one : many}`;
export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("");
export const safeHref = (url: string) => (/^https?:\/\//i.test(url) ? url : "#");
