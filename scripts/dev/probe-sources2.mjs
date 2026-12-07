const sources = [
  { id: "cls-telegraph2", url: "https://www.cls.cn/nodeapi/updateTelegraphList?app=CailianpressWeb&os=web&sv=7.7.5" },
  { id: "36kr-newsflash", url: "https://36kr.com/pp/api/newsflash?per_page=20" },
  { id: "baidu-finance", url: "https://top.baidu.com/api/board?platform=wise&tab=finance" },
  { id: "baidu-tech", url: "https://top.baidu.com/api/board?platform=wise&tab=tech" },
  { id: "sina-tech-rss", url: "https://rss.sina.com.cn/tech/rollnews.xml" },
  { id: "solidot-rss", url: "https://www.solidot.org/index.rss" },
  { id: "jiemian-rss", url: "https://a.jiemian.com/index.php?m=article&a=rss" },
  { id: "yicai-api", url: "https://www.yicai.com/api/ajax/getlistbycid?cid=53&page=1&pagesize=20" },
  { id: "thepaper-finance", url: "https://api.thepaper.cn/contentapi/nodeCont/getByChannelId?channelId=25950&pageSize=20" },
  { id: "pingwest-rss", url: "https://www.pingwest.com/feed" },
  { id: "geekpark-rss", url: "https://www.geekpark.net/rss" },
  { id: "leiphone-rss", url: "https://www.leiphone.com/feed" },
  { id: "eastmoney-hot", url: "https://newsapi.eastmoney.com/kuaixun/v1/getlist_102_ajaxResult_50_1_.html" },
  { id: "stcn-kuaixun", url: "https://api.stcn.com/api/article/list/kx?page=1&limit=20" },
  { id: "jin10", url: "https://flash-api.jin10.com/get_flash_list?channel=-8200&vip=1&max_time=" },
  { id: "wallstreetcn-v2", url: "https://api-one-wscn.awtmt.com/apiv1/content/lives?channel=global-channel&limit=30" }
];
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
async function probe(s) {
  const t0 = Date.now();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    const res = await fetch(s.url, { signal: ctrl.signal, headers: { "User-Agent": UA, "Accept": "*/*", "Accept-Language": "zh-CN,zh;q=0.9" } });
    clearTimeout(timer);
    const buf = Buffer.from(await res.arrayBuffer());
    const text = buf.toString("utf8");
    return { id: s.id, status: res.status, ms: Date.now() - t0, ct: (res.headers.get("content-type") || "").slice(0, 40), bytes: buf.length, head: text.replace(/\s+/g, " ").slice(0, 200) };
  } catch (e) {
    return { id: s.id, error: String((e && e.message) || e).slice(0, 120), ms: Date.now() - t0 };
  }
}
const results = [];
for (const s of sources) results.push(await probe(s));
console.log(JSON.stringify(results, null, 1));
