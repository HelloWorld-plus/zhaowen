# 朝闻 · 开发文档 v1

个人自用的 iOS 主屏应用（PWA）。每天 9:00 推送财经 + 科技最热 15 条，后续可持续加模块。

## 1. 功能清单（v1）

| 编号 | 功能 | 说明 |
|---|---|---|
| F1 | 今日热点列表 | 15 条：序号、标题、来源、分类标签、时间或热度 |
| F2 | 分类筛选 | 全部 / 财经 / 科技 |
| F3 | 下拉刷新 + 骨架屏 | 加载不闪白 |
| F4 | 本地缓存 | 断网也能看上次结果 |
| F5 | 看原文 | 点击在系统浏览器打开 |
| F6 | 每日 9:00 推送 | 锁屏显示前 3 条标题，点击进入列表 |
| F7 | 推送开关与订阅引导 | iOS 必须先添加到主屏幕、从图标启动后才能授权 |
| F8 | 深浅色跟随系统 | 含图标、启动画面、安全区适配 |
| F9 | 手动重新抓取 | GitHub Actions 手动触发 |

v1 明确不做：账号、评论、收藏、搜索、多设备同步、推送时间自定义、条数自定义（后两项放 v2）。

## 2. 技术选型

| 层 | 选型 | 理由 |
|---|---|---|
| 前端 | 原生 HTML + CSS + JS，无框架无构建 | 单页列表为主；零构建意味着改完即发布，以后复杂了再上框架 |
| 样式 | CSS 变量 + `prefers-color-scheme` + `backdrop-filter` + `env(safe-area-inset-*)` | iOS 观感：毛玻璃导航、跟随系统深浅色 |
| PWA | manifest + Service Worker | 独立图标、全屏运行、离线缓存、接收推送 |
| 聚合 | Node 20 原生 fetch，零依赖（RSS 轻量解析） | 依赖越少越不容易坏，Actions 里无需安装依赖 |
| 推送 | Web Push + VAPID（`web-push` 库） | iOS 16.4+ 支持，成熟稳定 |
| 调度 | GitHub Actions cron（注意 UTC） | 0 成本、无需服务器 |
| 托管 | GitHub Pages（自带 https） | 0 成本；PWA 必须 https |
| 迁移 | 同一套脚本可放服务器 systemd timer + nginx | 领到服务器后只换运行环境 |

## 3. 新闻源（全部已实测可用）

| 分类 | 源 | 热度信号 |
|---|---|---|
| 财经 | 百度热搜·财经榜 | hotScore（真实热度） |
| 财经 | 东方财富快讯 | 时间 + 评论数 |
| 财经 | 新浪财经 7×24 | 时间 + 个股热度 |
| 财经 | 华尔见闻快讯 | 时间 + score |
| 财经 | 第一财经 | NewsHot |
| 财经 | 界面新闻 RSS | 时间 |
| 科技 | 百度热搜·实时榜（关键词过滤） | hotScore |
| 科技 | IT之家 / 少数派 / Solidot / 极客公园 RSS | 时间 |
| 国际科技 | Hacker News API | score + 评论数 |

实测不可用、已排除：财联社、微博热搜、知乎热榜、36氪、虎嗅、澎湃、证券时报、金十、Google News（本机网络不通，GitHub Actions 上可能可用，v1 不依赖）。

已知取舍：百度热搜条目没有原文链接，点击会进入搜索结果页。

## 4. 排序与去重

1. 各源取最近若干条。
2. 热度在**源内**归一化（不同源量纲差几个数量级，不能混着比）。
3. 无热度信号的快讯按时间衰减。
4. 综合分 = 热度 × 0.6 + 时效 × 0.4。
5. 百度实时榜用财经/科技关键词表过滤，娱乐八卦不进列表。
6. 去重：标题归一化后二元词 Jaccard ≥ 0.6 视为同一条，保留分数高的。
7. 配额：财经 7 + 科技 8；某池不足由另一池补齐。
8. 最终按分数降序输出 15 条。

## 5. 数据契约 `web/data/news.json`

```json
{
  "generatedAt": "2026-12-07T12:30:00.000Z",
  "total": 15,
  "items": [
    { "rank": 1, "title": "...", "url": "...", "source": "百度热搜·财经",
      "category": "finance", "heat": 4843330, "publishedAt": "2026-12-07T11:55:00.000Z",
      "summary": "..." }
  ],
  "sources": [ { "id": "ithome", "ok": true, "count": 20 } ]
}
```

前端只认这个结构，以后换源、改排序都不用动前端。

## 6. 推送链路

- 08:50（北京时间）Actions 抓取并提交 `data/news.json`；09:00 发 Web Push。
- VAPID 私钥与手机订阅信息存 GitHub Actions Secrets，不进代码。
- v1 的小别扭：订阅信息需要你从 App 里复制一次、粘贴到仓库 Secret（单设备）。
- 限制：iOS 必须先添加到主屏幕并从图标启动才能授权；Actions 定时可能延迟数分钟。

## 7. 目录结构

```
zhaowen/
  docs/PLAN.md            本文档
  web/                    前端（PWA），也是 GitHub Pages 的站点根目录
    index.html  app.js  styles.css  sw.js  manifest.webmanifest  config.js
    modules/news.js  modules/push.js   按功能拆模块，以后加功能在这里加
    icons/                图标（由 make-icons.mjs 生成）
    data/news.json         聚合产物（放在站点内，前端直接拉）
  scripts/
    fetch-news.mjs        聚合 + 排序 + 去重
    push.mjs              发送 Web Push
    gen-vapid.mjs         生成推送密钥对
    make-icons.mjs        生成图标
    dev-server.mjs        本地预览
  .github/workflows/
    fetch-news.yml        每天 08:50 抓取并提交
    push.yml              每天 09:00 推送
    pages.yml             部署页面
  package.json
```

## 8. 隐私与仓库可见性（重要）

GitHub 免费账号的 Pages 只能用于**公开仓库**，所以代码和 `news.json` 任何人可见。推送密钥和订阅信息放 Secrets，不会公开。以后如果要加私人数据（待办、日记、账单），必须迁到自己的服务器或改用私有部署。

## 9. 后续扩展预留

前端按模块化组织：每个功能一个 `web/modules/*.js`，底部 Tab 栏留占位。候选模块：日程待办、天气、自定义 RSS 源、收藏稍后读、推送时间与条数可调、多设备订阅（需服务器）。
