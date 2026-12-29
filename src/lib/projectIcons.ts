import { web } from "./model.ts";

export type IconLink = { rel: string; href: string; sizes?: string };

function resolveWeb(href: string, base: string) {
  try {
    const url = new URL(href, base);
    return web(url.href) ? url.href : null;
  } catch {
    return null;
  }
}

export function rankIcons(links: IconLink[], page: string, baseHref?: string) {
  const base = (baseHref && resolveWeb(baseHref, page)) || page;
  const ranked: { src: string; score: number }[] = [];
  for (const link of links) {
    const rel = link.rel.toLowerCase().split(/\s+/);
    const touch =
      rel.includes("apple-touch-icon") ||
      rel.includes("apple-touch-icon-precomposed");
    if (!link.href.trim() || (!touch && !rel.includes("icon"))) continue;
    const src = resolveWeb(link.href, base);
    if (!src) continue;
    const size = Math.max(
      0,
      ...(link.sizes || "").split(/\s+/).map((s) => parseInt(s, 10) || 0),
    );
    const scalable = /\.svg(?:$|[?#])/i.test(src) || link.sizes === "any";
    // Prefer the full-color app icon over a tiny browser-tab favicon.
    const score = touch
      ? 4
      : size >= 128
        ? 3
        : scalable
          ? 2
          : size >= 48
            ? 1
            : 0;
    ranked.push({ src, score });
  }
  return [
    ...new Set(
      ranked.sort((a, b) => b.score - a.score).map((item) => item.src),
    ),
  ].slice(0, 6);
}

export function discoverIcons(head: string, page: string) {
  if (!head || !web(page)) return [];
  // Template content is inert. Only read attributes, never attach site markup to the app.
  const template = document.createElement("template");
  template.innerHTML = head;
  const links = Array.from(
    template.content.querySelectorAll("link[rel][href]"),
    (el) => ({
      rel: el.getAttribute("rel")!,
      href: el.getAttribute("href")!,
      sizes: el.getAttribute("sizes") ?? "",
    }),
  );
  return rankIcons(
    links,
    page,
    template.content.querySelector("base[href]")?.getAttribute("href") ??
      undefined,
  );
}

export function logoSources(
  url: string,
  advertised: string[],
  custom?: string,
) {
  const candidates = custom ? [custom, ...advertised] : advertised;
  return [...new Set([...candidates, new URL("/favicon.ico", url).href])];
}
