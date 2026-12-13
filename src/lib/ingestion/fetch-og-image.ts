import * as cheerio from "cheerio";
import { fetchHtmlWithSafeRedirects, resolvePublicTarget } from "./article-content";

// Reuse the article extractor's DNS pinning, redirect checks, byte cap and deadline.
export async function fetchOgImage(articleUrl: string): Promise<string | null> {
  try {
    const page = new URL(articleUrl);
    page.hash = "";
    const html = await fetchHtmlWithSafeRedirects(page.href, 5_000);
    const $ = cheerio.loadBuffer(html);
    const raw =
      $('meta[property="og:image"]').attr("content") ??
      $('meta[property="og:image:url"]').attr("content") ??
      $('meta[name="twitter:image"]').attr("content") ??
      $('meta[name="twitter:image:src"]').attr("content");
    if (!raw?.trim()) return null;

    const image = new URL(raw, page);
    image.hash = "";
    if (image.protocol !== "https:" || image.href.length > 4096) return null;
    const resolution = await resolvePublicTarget(image.href);
    return "target" in resolution ? image.href : null;
  } catch {
    return null;
  }
}
