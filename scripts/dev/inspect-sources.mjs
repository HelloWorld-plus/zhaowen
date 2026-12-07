const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
async function get(url) {
  const res = await fetch(url, { headers: { "User-Agent": UA, "Accept": "*/*", "Accept-Language": "zh-CN,zh;q=0.9" }, signal: AbortSignal.timeout(15000) });
  return await res.text();
}
function pick(o, keys) { const r = {}; for (const k of keys) if (k in o) r[k] = typeof o[k] === "string" ? o[k].slice(0, 80) : o[k]; return r; }
const out = {};

// 东方财富快讯
{
  const t = await get("https://newsapi.eastmoney.com/kuaixun/v1/getlist_102_ajaxResult_50_1_.html");
  const json = JSON.parse(t.replace(/^var ajaxResult=/, "").replace(/;?\s*$/, ""));
  const it = json.LivesList[0];
  out.eastmoney = { count: json.LivesList.length, keys: Object.keys(it), sample: pick(it, Object.keys(it).slice(0, 14)) };
}
// 新浪 7x24
{
  const j = JSON.parse(await get("https://zhibo.sina.com.cn/api/zhibo/feed?page=1&page_size=20&zhibo_id=152"));
  const it = j.result.data.feed.list[0];
  out.sina7x24 = { count: j.result.data.feed.list.length, keys: Object.keys(it), sample: pick(it, ["id","rich_text","title","create_time","docurl","tag","ext"]) };
}
// 华尔见闻
{
  const j = JSON.parse(await get("https://api-one-wscn.awtmt.com/apiv1/content/lives?channel=global-channel&limit=30"));
  const it = j.data.items[0];
  out.wallstreetcn = { count: j.data.items.length, keys: Object.keys(it), sample: pick(it, ["id","title","content_text","display_time","uri","score","importance"]) };
}
// 第一财经
{
  const j = JSON.parse(await get("https://www.yicai.com/api/ajax/getlistbycid?cid=53&page=1&pagesize=20"));
  const it = j[0];
  out.yicai = { count: j.length, keys: Object.keys(it).slice(0, 30), sample: pick(it, ["ID","Title","CreateDate","Url","ChannelName","Source","Summary"]) };
}
// 百度热搜 财经榜 + 实时榜
for (const tab of ["finance", "realtime"]) {
  const j = JSON.parse(await get("https://top.baidu.com/api/board?platform=wise&tab=" + tab));
  const card = j.data.cards[0];
  const item = card.content[0];
  const inner = item.content && item.content[0];
  out["baidu_" + tab] = {
    cards: j.data.cards.length,
    itemKeys: Object.keys(item),
    innerKeys: inner ? Object.keys(inner) : null,
    itemSample: pick(item, ["index","isTop","url","word","desc","hotScore","hotTag","appUrl","rawUrl","show"]),
    innerSample: inner ? pick(inner, Object.keys(inner).slice(0, 16)) : null
  };
}
// RSS 通用结构
for (const [id, url] of [["ithome","https://www.ithome.com/rss/"],["sspai","https://sspai.com/feed"],["sinaTech","https://rss.sina.com.cn/tech/rollnews.xml"],["solidot","https://www.solidot.org/index.rss"],["jiemian","https://a.jiemian.com/index.php?m=article&a=rss"]]) {
  const t = await get(url);
  const m = t.match(/<item[\s\S]*?<\/item>/i);
  const item = m ? m[0] : "";
  const fields = [...item.matchAll(/<([a-zA-Z:]+)[^>]*>([\s\S]{0,90}?)<\/\1>/g)].slice(0, 12).map(x => x[1] + "=" + x[2].replace(/\s+/g, " ").slice(0, 60));
  out["rss_" + id] = { items: (t.match(/<item[\s\S]*?<\/item>/gi) || []).length, fields };
}
// HN
{
  const ids = JSON.parse(await get("https://hacker-news.firebaseio.com/v0/topstories.json")).slice(0, 2);
  const it = JSON.parse(await get("https://hacker-news.firebaseio.com/v0/item/" + ids[0] + ".json"));
  out.hn = { sample: pick(it, ["id","title","url","score","descendants","time","by","type"]) };
}
console.log(JSON.stringify(out, null, 1));
