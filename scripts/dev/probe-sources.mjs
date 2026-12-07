// 临时探测脚本：验证各新闻源在本机网络下是否可达、返回什么结构
const sources = [
  { id: "hn-top", url: "https://hacker-news.firebaseio.com/v0/topstories.json" },
  { id: "36kr-rss", url: "https://36kr.com/feed" },
  { id: "ithome-rss", url: "https://www.ithome.com/rss/" },
  { id: "sspai-rss", url: "https://sspai.com/feed" },
  { id: "eastmoney-kuaixun", url: "https://newsapi.eastmoney.com/kuaixun/v1/getlist_102_ajaxResult_50_1_.html" },
  { id: "sina-7x24", url: "https://zhibo.sina.com.cn/api/zhibo/feed?page=1&page_size=20&zhibo_id=152" },
  { id: "cls-telegraph", url: "https://www.cls.cn/nodeapi/telegraphList?app=CailianpressWeb&os=web&sv=7.7.5" },
  { id: "weibo-hot", url: "https://weibo.com/ajax/side/hotSearch" },
  { id: "baidu-hot", url: "https://top.baidu.com/api/board?platform=wise&tab=realtime" },
  { id: "wallstreetcn-live", url: "https://api-one.wallstcn.com/apiv1/content/lives?channel=global-channel&limit=30" },
  { id: "huxiu-rss", url: "https://www.huxiu.com/rss/0.xml" },
  { id: "zhihu-hot", url: "https://www.zhihu.com/api/v3/feed/topstory/hot-lists/total?limit=50" },
  { id: "google-news-zh", url: "https://news.google.com/rss/search?q=%E7%A7%91%E6%8A%80&hl=zh-CN&gl=CN&ceid=CN:zh-Hans" }
];

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

async function probe(s) {
  const t0 = Date.now();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    const res = await fetch(s.url, {
      signal: ctrl.signal,
      headers: { "User-Agent": UA, "Accept": "*/*", "Accept-Language": "zh-CN,zh;q=0.9" }
    });
    clearTimeout(timer);
    const buf = Buffer.from(await res.arrayBuffer());
    const ct = res.headers.get("content-type") || "";
    const text = buf.toString("utf8");
    return {
      id: s.id,
      status: res.status,
      ms: Date.now() - t0,
      contentType: ct.slice(0, 60),
      bytes: buf.length,
      head: text.replace(/\s+/g, " ").slice(0, 260)
    };
  } catch (e) {
    return { id: s.id, error: String(e && e.message || e).slice(0, 160), ms: Date.now() - t0 };
  }
}

const results = [];
for (const s of sources) results.push(await probe(s));
console.log(JSON.stringify(results, null, 1));
