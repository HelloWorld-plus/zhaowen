(function () {
  "use strict";
  var ZW = (window.ZW = window.ZW || {});
  var cfg = window.ZHAOWEN_CONFIG || {};
  var CACHE_KEY = "zhaowen:news";
  var $ = function (id) {
    return document.getElementById(id);
  };
  var state = { data: null, filter: "all", view: "news", loading: false };

  function pad(n) {
    return n < 10 ? "0" + n : String(n);
  }

  // ---------- 数据 ----------
  function loadCached() {
    try {
      return JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
    } catch (e) {
      return null;
    }
  }

  function saveCache(data) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(data));
    } catch (e) {
      /* 存不下就算了 */
    }
  }

  function fetchNews() {
    return fetch("data/news.json?ts=" + Date.now(), { cache: "no-store" })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        saveCache(data);
        return data;
      });
  }

  // ---------- 渲染 ----------
  function heroDate() {
    var d = new Date();
    var week = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][d.getDay()];
    $("heroDate").textContent = d.getMonth() + 1 + "月" + d.getDate() + "日 " + week;
  }

  function heroSub() {
    if (!state.data) return;
    var t = new Date(state.data.generatedAt);
    $("heroSub").textContent =
      "共 " + state.data.total + " 条 · 更新于 " + pad(t.getHours()) + ":" + pad(t.getMinutes());
  }

  function showSkeleton() {
    $("list").hidden = true;
    $("state").hidden = true;
    $("skeleton").hidden = false;
    ZW.news.skeleton($("skeleton"), 6);
  }

  function showState(title, text, canRetry) {
    $("stateTitle").textContent = title;
    $("stateText").textContent = text;
    $("retryBtn").hidden = !canRetry;
    $("state").hidden = false;
    $("skeleton").hidden = true;
    $("list").hidden = true;
  }

  function showList() {
    var n = ZW.news.render($("list"), state.data.items, state.filter);
    $("skeleton").hidden = true;
    $("list").hidden = false;
    if (n === 0) showState("这个分类暂时没有内容", "换个分类看看，或下拉刷新。", false);
    else $("state").hidden = true;
    heroSub();
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $("toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.hidden = true;
    }, 2200);
  }

  function load(isRefresh) {
    if (state.loading) return;
    state.loading = true;
    $("refreshBtn").classList.add("is-spinning");
    $("ptr").classList.add("is-loading");
    if (!isRefresh && !state.data) showSkeleton();

    fetchNews()
      .then(function (data) {
        state.data = data;
        showList();
      })
      .catch(function () {
        var cached = loadCached();
        if (cached) {
          state.data = cached;
          showList();
          toast("网络不可用，显示的是上次内容");
        } else {
          showState("加载失败", "检查网络后重试。", true);
        }
      })
      .then(function () {
        state.loading = false;
        $("refreshBtn").classList.remove("is-spinning");
        $("ptr").classList.remove("is-loading");
        $("ptr").style.transform = "";
        $("ptr").style.opacity = "";
      });
  }

  // ---------- 交互 ----------
  function setFilter(f) {
    state.filter = f;
    var btns = $("seg").querySelectorAll(".seg-btn");
    var index = 0;
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute("data-filter") === f;
      btns[i].classList.toggle("is-active", on);
      if (on) index = i;
    }
    $("segPill").style.transform = "translateX(" + index * 100 + "%)";
    if (state.data) showList();
  }

  function setView(v) {
    state.view = v;
    $("viewNews").hidden = v !== "news";
    $("viewSettings").hidden = v !== "settings";
    var tabs = $("tabbar").querySelectorAll(".tab");
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle("is-active", tabs[i].getAttribute("data-view") === v);
    }
    window.scrollTo(0, 0);
    if (v === "settings") refreshPushState();
  }

  // 下拉刷新
  var pull = { start: 0, active: false, dist: 0 };

  function resetPull() {
    pull.active = false;
    pull.dist = 0;
    $("ptr").style.transform = "";
    $("ptr").style.opacity = "";
  }

  function onTouchStart(e) {
    if (state.view !== "news" || state.loading || window.scrollY > 0) return;
    pull.start = e.touches[0].clientY;
    pull.active = true;
    pull.dist = 0;
  }

  function onTouchMove(e) {
    if (!pull.active) return;
    var d = e.touches[0].clientY - pull.start;
    if (d <= 0 || window.scrollY > 0) {
      resetPull();
      return;
    }
    pull.dist = Math.min(d * 0.45, 80);
    $("ptr").style.transform = "translateY(" + (pull.dist - 44) + "px)";
    $("ptr").style.opacity = String(Math.min(1, pull.dist / 60));
  }

  function onTouchEnd() {
    if (!pull.active) return;
    var trigger = pull.dist > 55;
    resetPull();
    if (trigger) load(true);
  }

  // ---------- 推送 ----------
  function refreshPushState() {
    var sw = $("pushSwitch");
    var label = "每天 " + (cfg.PUSH_TIME || "09:00") + " 推送 " + (cfg.PUSH_COUNT || 15) + " 条热点";

    if (!ZW.push.supported()) {
      $("pushState").textContent = "当前浏览器不支持推送";
      sw.disabled = true;
      return;
    }
    if (!cfg.VAPID_PUBLIC_KEY) {
      $("pushState").textContent = label + "（尚未配置公钥，见 README）";
      sw.disabled = true;
      return;
    }
    sw.disabled = false;
    ZW.push.current().then(function (sub) {
      sw.setAttribute("aria-checked", sub ? "true" : "false");
      $("pushState").textContent = sub ? label : label + "（未开启）";
      $("subCard").hidden = !sub;
      if (sub) $("subBox").value = JSON.stringify(sub);
    });
  }

  function togglePush() {
    var on = $("pushSwitch").getAttribute("aria-checked") === "true";
    if (on) {
      ZW.push
        .unsubscribe()
        .then(function () {
          toast("已关闭推送");
          refreshPushState();
        })
        .catch(function () {
          toast("关闭失败");
        });
      return;
    }
    if (ZW.push.isIOS() && !ZW.push.isStandalone()) {
      toast("请先添加到主屏幕，再从图标打开");
      return;
    }
    ZW.push
      .subscribe()
      .then(function () {
        toast("已开启，记得复制订阅信息");
        refreshPushState();
      })
      .catch(function (e) {
        toast(e && e.message ? e.message : "开启失败");
      });
  }

  function fallbackCopy() {
    var box = $("subBox");
    box.select();
    try {
      document.execCommand("copy");
      toast("已复制");
    } catch (e) {
      toast("复制失败，请长按文本框手动复制");
    }
  }

  function copySub() {
    var text = $("subBox").value;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast("已复制");
      }, fallbackCopy);
    } else {
      fallbackCopy();
    }
  }

  function openRefetch() {
    if (!cfg.REPO_URL) {
      toast("先在 config.js 填入仓库地址");
      return;
    }
    window.open(cfg.REPO_URL + "/actions/workflows/fetch-news.yml", "_blank", "noopener");
  }

  function openAbout() {
    var n = state.data && state.data.sources ? state.data.sources.filter(function (s) { return s.ok; }).length : 0;
    $("aboutText").textContent = "v1 · 当前 " + (n || 12) + " 个新闻源在线";
    toast("数据来自公开财经科技媒体，点击条目可看原文");
  }

  function updateInstallHint() {
    $("installHint").hidden = !(ZW.push.isIOS() && !ZW.push.isStandalone());
  }

  // ---------- 启动 ----------
  function bind() {
    $("refreshBtn").addEventListener("click", function () {
      load(true);
    });
    $("retryBtn").addEventListener("click", function () {
      load(false);
    });
    $("seg").addEventListener("click", function (e) {
      var btn = e.target.closest(".seg-btn");
      if (btn) setFilter(btn.getAttribute("data-filter"));
    });
    $("tabbar").addEventListener("click", function (e) {
      var tab = e.target.closest(".tab");
      if (tab) setView(tab.getAttribute("data-view"));
    });
    $("pushSwitch").addEventListener("click", togglePush);
    $("copySubBtn").addEventListener("click", copySub);
    $("refetchRow").addEventListener("click", openRefetch);
    $("aboutRow").addEventListener("click", openAbout);

    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: true });
    document.addEventListener("touchend", onTouchEnd, { passive: true });

    window.addEventListener(
      "scroll",
      function () {
        $("topbar").classList.toggle("is-scrolled", window.scrollY > 36);
      },
      { passive: true }
    );
  }

  function init() {
    heroDate();
    setFilter("all");
    updateInstallHint();
    bind();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js").catch(function () {
        /* 注册失败不影响浏览 */
      });
    }
    var cached = loadCached();
    if (cached) {
      state.data = cached;
      showList();
    }
    load(false);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
