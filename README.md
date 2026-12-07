# 朝闻

个人自用的 iOS 主屏应用（PWA）：每天 9:00 推送财经 + 科技最热 15 条。

> 仅供个人学习使用。新闻内容版权归原作者及原媒体所有，本项目只做聚合与展示，不提供任何内容服务。

- 开发文档（功能清单、技术选型、新闻源、排序算法）：`docs/PLAN.md`
- 前端：`web/`（GitHub Pages 的站点根目录）
- 后端：GitHub Actions 定时任务 + `scripts/` 里的 Node 脚本，无需服务器

## 本地预览

```
npm install
npm run news     # 抓一次新闻，生成 web/data/news.json
npm run dev      # http://localhost:4321
```

## 部署步骤

### 1. 生成推送密钥

```
npm run keys
```

把公钥填进 `web/config.js` 的 `VAPID_PUBLIC_KEY`，私钥留着一会儿存进 GitHub Secret。

### 2. 建仓库并推送

仓库必须是**公开**的（GitHub 免费账号的 Pages 只支持公开仓库）。

```
git init
git add .
git commit -m "init: 朝闻 v1"
git remote add origin https://github.com/你的用户名/zhaowen.git
git branch -M main
git push -u origin main
```

### 3. 打开 GitHub Pages

仓库 → Settings → Pages → Build and deployment → Source 选 **GitHub Actions**。
之后每次推送 `web/` 下的改动会自动部署，地址是 `https://你的用户名.github.io/zhaowen/`。

### 4. 配置 Secrets

仓库 → Settings → Secrets and variables → Actions → New repository secret，加三个：

| 名字 | 值 |
|---|---|
| `VAPID_PUBLIC_KEY` | 第 1 步的公钥 |
| `VAPID_PRIVATE_KEY` | 第 1 步的私钥 |
| `PUSH_SUBSCRIPTION` | 手机上订阅后复制的那段 JSON（第 6 步） |

### 5. 装到手机

1. 用 **Safari** 打开 `https://你的用户名.github.io/zhaowen/`
2. 点底部分享按钮 → 添加到主屏幕
3. 从主屏幕图标打开

### 6. 开启推送

在应用的「设置」页打开「每日推送」，然后点「复制订阅信息」，
粘贴到第 4 步的 `PUSH_SUBSCRIPTION`。

想立刻验证：仓库 → Actions → 每日推送 → Run workflow。

## 日常维护

- 新闻源接口变了：改 `scripts/fetch-news.mjs` 里的 `SOURCES` 和对应解析函数。
- 换服务器：把 `scripts/fetch-news.mjs` 和 `scripts/push.mjs` 放到服务器上用 cron 或 systemd timer 跑，
  `web/` 用 nginx 托管即可，代码不用改。
