import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const RSS_URL = "https://rss.blog.naver.com/xoosl0331.xml";
const README_PATH = path.resolve(import.meta.dirname, "..", "README.md");
const START_MARKER = "<!-- BLOG-POST-LIST:START -->";
const END_MARKER = "<!-- BLOG-POST-LIST:END -->";

function decodeXmlEntities(str) {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function extractTag(block, tag) {
  const m = block.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "i"));
  return m ? decodeXmlEntities(m[1]) : "";
}

function toMobileUrl(rawLink) {
  const m = rawLink.match(/blog\.naver\.com\/xoosl0331\/(\d+)/);
  if (!m) return null;
  return `https://m.blog.naver.com/xoosl0331/${m[1]}`;
}

function formatDate(pubDateStr) {
  const d = new Date(pubDateStr);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

const res = await fetch(RSS_URL, { signal: AbortSignal.timeout(15000) });
if (!res.ok) {
  throw new Error(`RSS fetch failed: HTTP ${res.status}`);
}
const xml = await res.text();
const itemMatches = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)];

const posts = [];
for (const m of itemMatches) {
  const block = m[1];
  const title = extractTag(block, "title");
  const rawLink = extractTag(block, "link");
  const pubDate = extractTag(block, "pubDate");
  const mobileUrl = toMobileUrl(rawLink);
  if (!title || !mobileUrl) continue;
  posts.push({
    title,
    url: mobileUrl,
    date: formatDate(pubDate),
  });
  if (posts.length >= 7) break;
}

if (posts.length === 0) {
  throw new Error("No blog items parsed from RSS.");
}

const listMd = posts
  .map((p) => `- [${p.title}](${p.url})${p.date ? ` (${p.date})` : ""}`)
  .join("\n");

const readme = await readFile(README_PATH, "utf8");
const startIdx = readme.indexOf(START_MARKER);
const endIdx = readme.indexOf(END_MARKER);
if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
  throw new Error("BLOG-POST-LIST markers not found in README.md");
}

const updated =
  readme.slice(0, startIdx + START_MARKER.length) +
  "\n" +
  listMd +
  "\n" +
  readme.slice(endIdx);

await writeFile(README_PATH, updated, "utf8");
console.log(`Updated README.md with ${posts.length} mobile Naver blog links.`);
