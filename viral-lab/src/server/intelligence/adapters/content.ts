import { createHash } from "node:crypto";
import { XMLParser } from "fast-xml-parser";
import { parse } from "node-html-parser";

export interface FeedItem { id: string; title: string; url: string; summary: string; publishedAt: Date | null; raw: Record<string, unknown> }

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", textNodeName: "#text", processEntities: true });
const asArray = <T>(v: T | T[] | undefined | null): T[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
const text = (v: unknown): string => {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") return text((v as Record<string, unknown>)["#text"]);
  return String(v);
};

/** RSS 2.0 y Atom. */
export function parseFeed(xml: string): FeedItem[] {
  const doc = parser.parse(xml) as Record<string, unknown>;
  const channel = (doc.rss as Record<string, unknown> | undefined)?.channel as Record<string, unknown> | undefined;
  const feed = doc.feed as Record<string, unknown> | undefined;
  if (!channel && !feed) throw new Error("La respuesta no es un feed RSS ni Atom");
  const entries = asArray((channel?.item ?? feed?.entry) as Record<string, unknown> | Record<string, unknown>[] | undefined);
  return entries.flatMap((raw) => {
    const links = asArray(raw.link as unknown);
    const alternate = links.find((l) => typeof l === "object" && l !== null && ((l as Record<string, unknown>)["@rel"] ?? "alternate") === "alternate") as Record<string, unknown> | undefined;
    const url = (alternate ? text(alternate["@href"]) : text(links[0])).trim();
    const title = plain(text(raw.title));
    if (!title) return [];
    const date = new Date(text(raw.pubDate ?? raw.published ?? raw.updated));
    return [{
      id: text(raw.guid ?? raw.id) || url || title,
      title,
      url,
      summary: plain(text(raw.description ?? raw.summary ?? raw.content)).slice(0, 800),
      publishedAt: Number.isNaN(date.getTime()) ? null : date,
      raw,
    }];
  });
}

export function plain(html: string): string {
  return parse(html).textContent.replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

/** Texto principal de una página, un bloque por línea y sin navegación: lo que se compara entre visitas. */
export function extractText(html: string): string {
  const root = parse(html, { blockTextElements: { script: false, style: false, noscript: false } });
  root.querySelectorAll("script,style,noscript,nav,header,footer,aside,form,svg,iframe,[aria-hidden=true],[role=navigation]").forEach((n) => n.remove());
  const main = root.querySelector("main") ?? root.querySelector("article") ?? root.querySelector("body") ?? root;
  const lines: string[] = [];
  for (const node of main.querySelectorAll("h1,h2,h3,h4,p,li,td,blockquote")) {
    // Un <li> que contiene párrafos ya aporta sus líneas por separado.
    if (node.querySelector("p,li")) continue;
    const line = node.textContent.replace(/\s+/g, " ").trim();
    if (line.length > 2 && lines.at(-1) !== line) lines.push(line);
  }
  return lines.join("\n") || main.textContent.replace(/\s+/g, " ").trim();
}

export const hash = (value: string) => createHash("sha256").update(value).digest("hex");

export interface TextDiff { added: string[]; removed: string[]; meaningful: boolean }

/** Fechas, contadores y cambios mínimos no cuentan como novedad. */
export function diffText(before: string, after: string): TextDiff {
  const norm = (line: string) => line.toLowerCase().replace(/\d+/g, "#").replace(/\s+/g, " ").trim();
  const old = new Set(before.split("\n").map(norm));
  const now = new Set(after.split("\n").map(norm));
  const added = after.split("\n").filter((l) => l && !old.has(norm(l)));
  const removed = before.split("\n").filter((l) => l && !now.has(norm(l)));
  const size = [...added, ...removed].reduce((s, l) => s + l.length, 0);
  return { added, removed, meaningful: size >= 40 };
}

const RELEVANT = /algorit|algorithm|recommend|recomend|ranking|rank|feed|for you|reel|short|creator|creador|eligib|elegib|guideline|normas|originality|original content|trend|tendenc|search|b[uú]squeda|retention|watch time|audio|monetiz|discover|descubr/i;
export const isRelevantToCreators = (value: string) => RELEVANT.test(value);
