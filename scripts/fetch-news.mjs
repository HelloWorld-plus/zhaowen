#!/usr/bin/env node
// 朝闻 · 新闻聚合
// 抓取多源 → 源内热度归一化 → 关键词分类 → 去重 → 财经 7 + 科技 8 → data/news.json
import { writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = resolve(ROOT, "web/data/news.json");
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const QUOTA = { finance: 7, tech: 8 };
// 国际源只作补充：降权 + 限量；其余源每源最多 4 条，避免单一来源刷屏
const SOURCE_WEIGHT = { hn: 0.7 };
const SOURCE_CAP = { hn: 3 };
const DEFAULT_CAP = 4;
const NO_HEAT_BASELINE = 0.5;
const TOTAL = 15;
const PER_SOURCE = 25;

// ---------- 工具 ----------
async function fetchText(url, timeout = 15000) {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, "Accept": "*/*", "Accept-Language": "zh-CN,zh;q=0.9" },
    signal: AbortSignal.timeout(timeout)
  });
  if (!res.ok) throw new Error("HTTP " + res.status);
  return await res.text();
}

function clean(s = "") {
  return decodeEntities(
    String(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, "")
  ).replace(/\s+/g, " ").trim();
}

function decodeEntities(s) {
  return s
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)));
}

// 把"2026-12-07 20:09:15"这类无时区的时间按北京时间解析
function parseLocal(s) {
  if (!s) return null;
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 8, +m[5], +(m[6] || 0));
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : t;
}

// 快讯没有标题字段时取第一句话做标题，避免把正文拦腰截断
function headline(text, max = 40) {
  const t = clean(text);
  const first = t.split(/[，。；！？]/)[0].trim();
  if (first.length >= 6 && first.length <= max) return first;
  return t.length > max ? t.slice(0, max - 1) + "…" : t;
}

function getTag(block, tag) {
  const m = block.match(new RegExp("<" + tag + "[^>]*>([\\s\\S]*?)</" + tag + ">", "i"));
  return m ? m[1] : "";
}

function parseRss(xml) {
  const out = [];
  for (const m of xml.matchAll(/<item[\s\S]*?<\/item>/gi)) {
    const b = m[0];
    const title = clean(getTag(b, "title"));
    const url = clean(getTag(b, "link"));
    const pub = clean(getTag(b, "pubDate"));
    if (!title || !url) continue;
    out.push({ title, url, summary: clean(getTag(b, "description")).slice(0, 120), publishedAt: Date.parse(pub) || null });
  }
  return out;
}

// ---------- 关键词分类 ----------
const FIN = ["股市","A股","港股","美股","上证","深证","创业板","科创板","央行","降息","降准","利率","汇率","人民币","美元","国债","债券","基金","理财","保险","银行","证券","期货","黄金","原油","大宗","楼市","房价","地产","房贷","通胀","CPI","PPI","GDP","财政","税收","关税","上市","IPO","融资","并购","财报","营收","净利润","市值","股东","分红","证监会","发改委","经济","金融","投资","贸易","出口","进口","央行","货币政策","资本市场","国债","收益率","破净","规模","亿元","万亿元"];
const TECH = ["科技","芯片","半导体","AI","人工智能","大模型","算力","机器人","自动驾驶","新能源","电动车","电池","光伏","5G","6G","卫星","航天","火箭","量子","区块链","加密","比特币","苹果","华为","小米","特斯拉","英伟达","谷歌","微软","OpenAI","手机","操作系统","鸿蒙","安卓","iOS","互联网","电商","云计算","数据中心","开源","漏洞","黑客","网络安全","游戏","数码","发布会","折叠屏","显卡","GPU","CPU","存储","面板","无人机","智能","软件","APP","应用","编程","代码","开发者","模型","训练","推理","智驾","载人","飞船","空间站","国产","操作系统"];

// 娱乐/社会类词表：百度实时榜是全站综合榜，靠它挡掉八卦
const BLOCK = ["明星","网红","直播","综艺","恋情","离婚","出轨","去世","身亡","车祸","逮捕","刑拘","球员","演唱会","票房","奥运","世界杯","粉丝","剧组","导演","主演","偶像","选秀","歌手","演员","球星","NBA","CBA","英超","欧冠","彩票","中奖","相亲","婚礼","抚养权","塌房","吃瓜","恋情曝光","自曝","相拥","表白","女子","男子","网友","老人","大妈","小伙","姑娘","吵架","打架","报警","派出所","拘留","罚款","吐槽","翻车","走红","爆火","刷屏","围观","深夜","街头","地铁","公交","超市","外卖","快递"];

// 百度实时榜是全站综合榜，用高精度词表，避免"女子买黄金"这类社会新闻混进财经
const FIN_STRONG = ["股市","A股","港股","美股","上证","深证","创业板","科创板","央行","降息","降准","利率","汇率","国债","债券","基金","理财","保险","银行","证券","期货","楼市","房价","通胀","CPI","PPI","GDP","财政","税收","关税","IPO","融资","并购","财报","营收","净利润","市值","证监会","发改委","货币政策","资本市场","收益率","原油","大宗商品","加密货币","比特币","经济工作"];
const TECH_STRONG = ["芯片","半导体","AI","人工智能","大模型","算力","机器人","自动驾驶","新能源","电动车","动力电池","光伏","5G","6G","卫星","航天","火箭","量子","区块链","苹果","华为","小米","特斯拉","英伟达","谷歌","微软","OpenAI","鸿蒙","安卓","iOS","云计算","数据中心","开源","漏洞","网络安全","折叠屏","显卡","GPU","CPU","无人机","操作系统","智驾","空间站","飞船","载人航天","光刻","存储芯片"];

// 只看标题，不看摘要（摘要里常带无关的科技词）
function classify(title, strict = false) {
  const t = String(title).toLowerCase();
  if (BLOCK.some((k) => t.includes(k.toLowerCase()))) return null;
  const F = strict ? FIN_STRONG : FIN;
  const T = strict ? TECH_STRONG : TECH;
  const f = F.filter((k) => t.includes(k.toLowerCase())).length;
  const g = T.filter((k) => t.includes(k.toLowerCase())).length;
  if (f === 0 && g === 0) return null;
  return f >= g ? "finance" : "tech";
}

// ---------- 各源解析 ----------
async function rss(url) {
  return parseRss(await fetchText(url)).slice(0, PER_SOURCE);
}

async function board(tab) {
  const j = JSON.parse(await fetchText("https://top.baidu.com/api/board?platform=pc&tab=" + tab));
  const list = j?.data?.cards?.[0]?.content || [];
  return list.slice(0, PER_SOURCE).map((it) => ({
    title: it.word,
    url: it.rawUrl || it.url,
    summary: (it.desc || "").slice(0, 120),
    heat: Number(it.hotScore) || 0,
    publishedAt: null
  })).filter((x) => x.title && x.url);
}

async function eastmoney() {
  const t = await fetchText("https://newsapi.eastmoney.com/kuaixun/v1/getlist_102_ajaxResult_50_1_.html");
  const j = JSON.parse(t.replace(/^var ajaxResult=/, "").replace(/;?\s*$/, ""));
  return (j.LivesList || []).slice(0, PER_SOURCE).map((it) => ({
    title: clean(it.title),
    url: it.url_w || it.url_m,
    summary: clean(it.digest).slice(0, 120),
    heat: Number(it.commentnum) || 0,
    publishedAt: parseLocal(it.showtime)
  })).filter((x) => x.title && x.url);
}

async function sina7x24() {
  const j = JSON.parse(await fetchText("https://zhibo.sina.com.cn/api/zhibo/feed?page=1&page_size=30&zhibo_id=152"));
  const list = j?.result?.data?.feed?.list || [];
  return list.slice(0, PER_SOURCE).map((it) => {
    let heat = 0;
    try {
      const ext = typeof it.ext === "string" ? JSON.parse(it.ext) : it.ext || {};
      for (const s of ext.stocks || []) heat = Math.max(heat, Number(s.hot) || 0);
    } catch {}
    const text = clean(it.rich_text);
    const m = text.match(/^【([^】]+)】(.*)$/);
    return {
      title: m ? m[1] : headline(text),
      url: it.docurl,
      summary: (m ? m[2] : text).slice(0, 120),
      heat,
      publishedAt: parseLocal(it.create_time)
    };
  }).filter((x) => x.title && x.url);
}

async function wallstreetcn() {
  const j = JSON.parse(await fetchText("https://api-one-wscn.awtmt.com/apiv1/content/lives?channel=global-channel&limit=30"));
  return (j?.data?.items || []).slice(0, PER_SOURCE).map((it) => ({
    title: clean(it.title) || headline(it.content_text),
    url: it.uri,
    summary: clean(it.content_text).slice(0, 120),
    heat: Number(it.score) > 1 ? Number(it.score) : 0,
    publishedAt: it.display_time ? it.display_time * 1000 : null
  })).filter((x) => x.title && x.url);
}

async function yicai() {
  const j = JSON.parse(await fetchText("https://www.yicai.com/api/ajax/getlistbycid?cid=53&page=1&pagesize=25"));
  return (Array.isArray(j) ? j : []).slice(0, PER_SOURCE).map((it) => ({
    title: clean(it.NewsTitle),
    url: "https://www.yicai.com/news/" + it.NewsID + ".html",
    summary: clean(it.NewsNotes).slice(0, 120),
    heat: Number(it.NewsHot) || 0,
    publishedAt: parseLocal(it.CreateDate)
  })).filter((x) => x.title);
}

async function hackerNews() {
  const ids = (JSON.parse(await fetchText("https://hacker-news.firebaseio.com/v0/topstories.json")) || []).slice(0, 25);
  const items = await Promise.all(ids.map(async (id) => {
    try {
      const it = JSON.parse(await fetchText("https://hacker-news.firebaseio.com/v0/item/" + id + ".json", 10000));
      if (!it || it.type !== "story" || !it.title) return null;
      return {
        title: clean(it.title),
        url: it.url || "https://news.ycombinator.com/item?id=" + it.id,
        summary: "",
        heat: (Number(it.score) || 0) + 2 * (Number(it.descendants) || 0),
        publishedAt: it.time ? it.time * 1000 : null
      };
    } catch { return null; }
  }));
  return items.filter(Boolean);
}

const SOURCES = [
  { id: "baidu-finance", name: "百度热搜·财经", category: "finance", reclassify: true, run: () => board("finance") },
  { id: "baidu-realtime", name: "百度热搜", category: "auto", run: () => board("realtime") },
  { id: "eastmoney", name: "东方财富", category: "finance", run: eastmoney },
  { id: "sina7x24", name: "新浪财经", category: "finance", run: sina7x24 },
  { id: "wallstreetcn", name: "华尔街见闻", category: "finance", run: wallstreetcn },
  { id: "yicai", name: "第一财经", category: "finance", run: yicai },
  { id: "jiemian", name: "界面新闻", category: "finance", run: () => rss("https://a.jiemian.com/index.php?m=article&a=rss") },
  { id: "ithome", name: "IT之家", category: "tech", run: () => rss("https://www.ithome.com/rss/") },
  { id: "sspai", name: "少数派", category: "tech", run: () => rss("https://sspai.com/feed") },
  { id: "solidot", name: "Solidot", category: "tech", run: () => rss("https://www.solidot.org/index.rss") },
  { id: "geekpark", name: "极客公园", category: "tech", run: () => rss("https://www.geekpark.net/rss") },
  { id: "hn", name: "Hacker News", category: "tech", run: hackerNews }
];

// ---------- 评分、去重、挑选 ----------
function scoreAll(items, now) {
  const bySource = new Map();
  for (const it of items) {
    if (!bySource.has(it.sourceId)) bySource.set(it.sourceId, []);
    bySource.get(it.sourceId).push(it);
  }
  for (const group of bySource.values()) {
    const max = Math.max(1, ...group.map((g) => g.heat || 0));
    for (const it of group) {
      const heatNorm = it.heat > 0 ? Math.log10(1 + it.heat) / Math.log10(1 + max) : NO_HEAT_BASELINE;
      const ageH = it.publishedAt ? Math.max(0, (now - it.publishedAt) / 3600000) : 6;
      const recency = Math.exp(-ageH / 12);
      it.score = (heatNorm * 0.6 + recency * 0.4) * (SOURCE_WEIGHT[it.sourceId] ?? 1);
    }
  }
}

function normTitle(t) {
  return String(t).toLowerCase().replace(/[\s\p{P}\p{S}]/gu, "");
}
function bigrams(s) {
  const set = new Set();
  for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
  return set;
}
// 相似度取 Jaccard 与重叠系数中较大的一个：
// 同一事件的不同表述往往"短标题被长标题包含"，Jaccard 会偏低，重叠系数能抓住
function similarity(a, b) {
  const A = bigrams(a), B = bigrams(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  const union = A.size + B.size - inter;
  return Math.max(inter / union, inter / Math.min(A.size, B.size));
}
function dedupe(items) {
  const sorted = [...items].sort((a, b) => b.score - a.score);
  const kept = [];
  let merged = 0;
  for (const it of sorted) {
    const key = normTitle(it.title);
    if (key.length < 4) continue;
    if (kept.some((k) => similarity(key, normTitle(k.title)) >= 0.6)) { merged++; continue; }
    kept.push(it);
  }
  dedupe.merged = merged;
  return kept;
}

// ---------- 主流程 ----------
const now = Date.now();
const all = [];
const report = [];

for (const src of SOURCES) {
  try {
    const raw = await src.run();
    let kept = 0;
    for (const it of raw) {
      if (!it.title || !it.url) continue;
      if (!/^https?:\/\//i.test(it.url)) continue; // 丢弃非 http(s) 链接
      let category = src.category;
      if (category === "auto") {
        category = classify(it.title, true);
        if (!category) continue;
      } else if (src.reclassify) {
        // 财经榜里混着 AI、芯片这类科技新闻，命中科技词就归到科技池
        const c = classify(it.title);
        if (c) category = c;
      }
      // 太旧的新闻不进"今日热点"
      if (it.publishedAt && now - it.publishedAt > 36 * 3600000) continue;
      all.push({ ...it, sourceId: src.id, source: src.name, category });
      kept++;
    }
    report.push({ id: src.id, name: src.name, ok: true, fetched: raw.length, kept });
  } catch (e) {
    report.push({ id: src.id, name: src.name, ok: false, error: String(e && e.message || e).slice(0, 120) });
  }
}

scoreAll(all, now);
const unique = dedupe(all);

const pools = {
  finance: unique.filter((i) => i.category === "finance").sort((a, b) => b.score - a.score),
  tech: unique.filter((i) => i.category === "tech").sort((a, b) => b.score - a.score)
};
// 带单源上限的挑选
function takeWithCap(candidates, n, picked, count) {
  const out = [];
  for (const it of candidates) {
    if (out.length >= n) break;
    if (picked.includes(it)) continue;
    const cap = SOURCE_CAP[it.sourceId] ?? DEFAULT_CAP;
    const used = count[it.sourceId] || 0;
    if (used >= cap) continue;
    count[it.sourceId] = used + 1;
    out.push(it);
  }
  return out;
}

const picked = [];
const used = {};
// 国际科技保底 2 条：中文为主，但保证有几条国际视角
for (const it of pools.tech.filter((i) => i.sourceId === "hn").slice(0, 2)) {
  picked.push(it);
  used.hn = (used.hn || 0) + 1;
}
for (const cat of ["finance", "tech"]) {
  // 保底条目已占的名额要扣掉，否则会多选、最后按分数截断时又把保底挤掉
  const room = Math.max(0, QUOTA[cat] - picked.filter((i) => i.category === cat).length);
  for (const it of takeWithCap(pools[cat], room, picked, used)) picked.push(it);
}
if (picked.length < TOTAL) {
  const rest = unique.sort((a, b) => b.score - a.score);
  for (const it of takeWithCap(rest, TOTAL - picked.length, picked, used)) picked.push(it);
}
const items = picked
  .sort((a, b) => b.score - a.score)
  .slice(0, TOTAL)
  .map((it, i) => ({
    rank: i + 1,
    title: it.title,
    url: it.url,
    source: it.source,
    category: it.category,
    heat: it.heat > 0 ? it.heat : null,
    publishedAt: it.publishedAt ? new Date(it.publishedAt).toISOString() : null,
    summary: it.summary || ""
  }));

const payload = {
  generatedAt: new Date(now).toISOString(),
  total: items.length,
  counts: {
    finance: items.filter((i) => i.category === "finance").length,
    tech: items.filter((i) => i.category === "tech").length
  },
  items,
  sources: report
};

await mkdir(dirname(OUT), { recursive: true });
await writeFile(OUT, JSON.stringify(payload, null, 2) + "\n", "utf8");

console.log("=== 源状态 ===");
for (const r of report) {
  console.log((r.ok ? "OK  " : "FAIL") + "  " + r.name.padEnd(12) + (r.ok ? " fetched=" + r.fetched + " kept=" + r.kept : " " + r.error));
}
console.log("\n=== 候选池 ===  财经 " + pools.finance.length + " / 科技 " + pools.tech.length + "（去重后，合并重复 " + dedupe.merged + " 条）");
console.log("\n=== Top " + items.length + " ===");
for (const it of items) {
  const tag = it.category === "finance" ? "财经" : "科技";
  const meta = it.publishedAt ? new Date(it.publishedAt).toISOString().slice(11, 16) + "Z" : "热度 " + it.heat;
  console.log(String(it.rank).padStart(2) + ". [" + tag + "] " + it.title.slice(0, 40) + "  · " + it.source + " · " + meta);
}
console.log("\n写入 " + OUT);
