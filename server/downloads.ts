import * as cheerio from "cheerio";

export type CollegeDownloadLink = {
  title: string;
  url: string;
  sizeLabel: string;
  isFile: boolean;
};

export const DOWNLOADS_SOURCE_URL = "https://gndec.ac.in/?q=node/85";
const BASE_URI = "https://gndec.ac.in/";

const FILE_EXTENSIONS = [
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
  ".zip",
  ".rar",
  ".jpg",
  ".jpeg",
  ".png",
  ".txt",
  ".csv",
  ".html",
];

/** Student-priority rules — port of Android DownloadsParser.PRIORITY_RULES. */
const PRIORITY_RULES: Array<[string, number]> = [
  ["bus pass", 100],
  ["gate pass", 95],
  ["vehicle", 95],
  ["identity card", 90],
  ["id card", 90],
  ["bonafide", 85],
  ["degree", 80],
  ["no-dues", 80],
  ["no dues", 80],
  ["railway", 75],
  ["migration", 70],
  ["scholarship", 70],
  ["re-admission", 65],
  ["readmission", 65],
  ["detainee", 65],
  ["hostel", 60],
  ["library", 55],
  ["marks card", 50],
  ["dmc", 50],
  ["gazette", 45],
  ["medical", 40],
  ["result", 40],
  ["undertaking", 35],
  ["transport", 30],
  ["auditorium", 25],
  ["mentoring", 20],
  ["proforma", 20],
  ["ta/da", 20],
  ["honorarium", 20],
  ["covering letter", 20],
  ["fire safety", 15],
];

function priority(title: string): number {
  const lower = title.toLowerCase();
  let score = 10;
  for (const [keyword, value] of PRIORITY_RULES) {
    if (lower.includes(keyword)) {
      score = value;
      break;
    }
  }
  if (/\b(staff|faculty|employee|employees)\b/i.test(title) && !/\bstudent/i.test(title)) {
    score -= 40;
  }
  return score;
}

function isFileUrl(url: string): boolean {
  const path = url.split("?")[0].toLowerCase();
  return FILE_EXTENSIONS.some(ext => path.endsWith(ext));
}

function absoluteUrl(href: string): string | null {
  const raw = href.trim();
  if (!raw || raw.startsWith("#") || raw.toLowerCase().startsWith("javascript:")) return null;
  try {
    return new URL(raw, BASE_URI).toString();
  } catch {
    return null;
  }
}

/** Parse college Downloads page HTML into student-priority sorted links. */
export function parseDownloadsHtml(html: string): CollegeDownloadLink[] {
  const $ = cheerio.load(html);
  const byUrl = new Map<string, CollegeDownloadLink>();

  // Prefer the content region; fall back to whole document.
  const roots = ["#content-content", "#content", ".node .content", "body"];
  let $root = $("body");
  for (const sel of roots) {
    const found = $(sel).first();
    if (found.length) {
      $root = found;
      break;
    }
  }

  $root.find("a[href]").each((_, el) => {
    const $a = $(el);
    const href = absoluteUrl($a.attr("href") ?? "");
    if (!href) return;
    // Skip pure site chrome (same-page anchors already filtered).
    if (href.includes("gndec.ac.in/?q=user") || href.includes("gndec.ac.in/?q=logout")) return;
    const title = $a.text().replace(/\s+/g, " ").trim();
    if (!title || title.length < 3) return;
    // Ignore menu-looking short labels without file characteristics unless PDF-ish
    const lower = title.toLowerCase();
    if (["home", "contact", "about us", "login"].includes(lower)) return;

    let sizeLabel = "";
    const rowText = $a.closest("tr").text().replace(/\s+/g, " ").trim();
    const sizeMatch = rowText.match(/(\d+(?:\.\d+)?\s?(?:KB|MB|GB|bytes))/i);
    if (sizeMatch) sizeLabel = sizeMatch[1];

    const existing = byUrl.get(href);
    if (!existing) {
      byUrl.set(href, {
        title,
        url: href,
        sizeLabel,
        isFile: isFileUrl(href),
      });
    } else if (!existing.sizeLabel && sizeLabel) {
      byUrl.set(href, { ...existing, sizeLabel });
    }
  });

  return [...byUrl.values()].sort((a, b) => priority(b.title) - priority(a.title) || a.title.localeCompare(b.title));
}

type Cache = {
  links: CollegeDownloadLink[];
  fetchedAt: number;
};

let cache: Cache | null = null;
let inFlight: Promise<Cache> | null = null;
const FRESH_MS = 48 * 60 * 60 * 1000;

async function fetchDownloads(): Promise<Cache> {
  const response = await fetch(DOWNLOADS_SOURCE_URL, {
    headers: {
      "User-Agent": "NextLectureWeb/1.0 (+https://nextlecture.app)",
      Accept: "text/html,application/xhtml+xml",
    },
  });
  if (!response.ok) {
    throw new Error(`Downloads page returned ${response.status}`);
  }
  const html = await response.text();
  const links = parseDownloadsHtml(html);
  if (links.length === 0) {
    throw new Error("No download links were found on the official page.");
  }
  return { links, fetchedAt: Date.now() };
}

export async function getCollegeDownloads(forceRefresh = false): Promise<{
  links: CollegeDownloadLink[];
  fetchedAt: number;
  sourceUrl: string;
  servedFromCache: boolean;
}> {
  if (!forceRefresh && cache && Date.now() - cache.fetchedAt < FRESH_MS) {
    return { ...cache, sourceUrl: DOWNLOADS_SOURCE_URL, servedFromCache: true };
  }
  if (!forceRefresh && inFlight) {
    const result = await inFlight;
    return { ...result, sourceUrl: DOWNLOADS_SOURCE_URL, servedFromCache: false };
  }
  inFlight = fetchDownloads()
    .then(result => {
      cache = result;
      return result;
    })
    .finally(() => {
      inFlight = null;
    });
  try {
    const result = await inFlight;
    return { ...result, sourceUrl: DOWNLOADS_SOURCE_URL, servedFromCache: false };
  } catch (error) {
    if (cache) {
      return { ...cache, sourceUrl: DOWNLOADS_SOURCE_URL, servedFromCache: true };
    }
    throw error;
  }
}
