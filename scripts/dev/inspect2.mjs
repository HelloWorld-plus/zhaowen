const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
async function get(u){ const r = await fetch(u,{headers:{"User-Agent":UA,"Accept":"*/*"},signal:AbortSignal.timeout(15000)}); return await r.text(); }
const out = {};
{
  const j = JSON.parse(await get("https://www.yicai.com/api/ajax/getlistbycid?cid=53&page=1&pagesize=5"));
  const it = j[0];
  out.yicaiKeys = Object.keys(it);
  out.yicaiSample = {};
  for (const k of Object.keys(it)) { const v = it[k]; if (typeof v === "string" && v.length && v.length < 120) out.yicaiSample[k] = v; else if (typeof v === "number") out.yicaiSample[k] = v; }
}
{
  const t = await get("https://newsapi.eastmoney.com/kuaixun/v1/getlist_102_ajaxResult_5_1_.html");
  const j = JSON.parse(t.replace(/^var ajaxResult=/, "").replace(/;?\s*$/, ""));
  const it = j.LivesList[0];
  out.eastmoneyTime = { showtime: it.showtime, ordertime: it.ordertime, commentnum: it.commentnum, type: it.type, simtype_zh: it.simtype_zh, column: it.column };
}
for (const [key, url] of [["baidu_pc_realtime","https://top.baidu.com/api/board?platform=pc&tab=realtime"],["baidu_pc_finance","https://top.baidu.com/api/board?platform=pc&tab=finance"]]) {
  try {
    const j = JSON.parse(await get(url));
    const card = j.data.cards[0];
    const item = card.content[0];
    out[key] = { itemKeys: Object.keys(item), sample: { word: item.word, hotScore: item.hotScore, index: item.index, desc: (item.desc||"").slice(0,60), url: (item.url||"").slice(0,70), rawUrl: (item.rawUrl||"").slice(0,70) } };
  } catch (e) { out[key] = { error: String(e.message).slice(0,100) }; }
}
console.log(JSON.stringify(out, null, 1));
