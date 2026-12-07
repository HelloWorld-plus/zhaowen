#!/usr/bin/env node
// 朝闻 · 发送每日推送
// 需要环境变量：VAPID_PUBLIC_KEY、VAPID_PRIVATE_KEY、PUSH_SUBSCRIPTION
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as webpushNs from "web-push";
// 新版 web-push 是纯 ESM 具名导出，旧版是 CommonJS 默认导出，两种都兼容
const webpush = webpushNs.default || webpushNs;

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const NEWS = resolve(ROOT, "web/data/news.json");

const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, PUSH_SUBSCRIPTION } = process.env;

const data = JSON.parse(await readFile(NEWS, "utf8"));
// 锁屏通知一行放不下太长的标题，每条截到 30 字
function shortTitle(t) {
  return t.length > 30 ? t.slice(0, 29) + "…" : t;
}

const body = data.items
  .slice(0, 3)
  .map(function (it) {
    return it.rank + ". " + shortTitle(it.title);
  })
  .join("\n");
const payload = JSON.stringify({ title: "朝闻 · 今日热点", body: body, url: "./" });

if (process.argv.includes("--dry-run")) {
  console.log("推送内容预览：\n" + payload);
  process.exit(0);
}

if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
  console.warn("缺少 VAPID 密钥，跳过推送。");
  process.exit(0);
}
if (!PUSH_SUBSCRIPTION) {
  console.warn("缺少 PUSH_SUBSCRIPTION，跳过推送。");
  process.exit(0);
}

webpush.setVapidDetails(
  VAPID_SUBJECT || "mailto:zhaowen@example.com",
  VAPID_PUBLIC_KEY,
  VAPID_PRIVATE_KEY
);

try {
  const res = await webpush.sendNotification(JSON.parse(PUSH_SUBSCRIPTION), payload, { TTL: 3600 });
  console.log("推送已发送，状态码 " + res.statusCode);
} catch (e) {
  console.error("推送失败：" + (e && e.message));
  if (e && (e.statusCode === 404 || e.statusCode === 410)) {
    console.error("订阅已失效：请在手机上重新开启推送，并把新的订阅信息更新到 PUSH_SUBSCRIPTION。");
  }
  process.exit(1);
}
