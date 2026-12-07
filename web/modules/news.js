(function () {
  "use strict";
  var ZW = (window.ZW = window.ZW || {});

  function pad(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function formatTime(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    var min = Math.round((Date.now() - d.getTime()) / 60000);
    if (min < 1) return "刚刚";
    if (min < 60) return min + " 分钟前";
    var h = Math.round(min / 60);
    if (h < 6) return h + " 小时前";
    var now = new Date();
    var sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    if (sameDay) return pad(d.getHours()) + ":" + pad(d.getMinutes());
    return d.getMonth() + 1 + "月" + d.getDate() + "日";
  }

  function formatHeat(heat) {
    if (!heat) return "";
    if (heat >= 10000) return (heat / 10000).toFixed(1).replace(/\.0$/, "") + "万热度";
    return heat + " 热度";
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // 只允许 http/https 链接，防止数据源里混入 javascript: 之类的协议
  function safeUrl(u) {
    return /^https?:\/\//i.test(String(u || "")) ? String(u) : "#";
  }

  function renderItem(it) {
    var isFin = it.category === "finance";
    var tagCls = isFin ? "tag-finance" : "tag-tech";
    var meta = it.publishedAt ? formatTime(it.publishedAt) : formatHeat(it.heat);
    return (
      '<li class="item"><a class="item-link" href="' + escapeHtml(safeUrl(it.url)) + '" target="_blank" rel="noopener noreferrer">' +
      '<span class="rank' + (it.rank <= 3 ? " is-top" : "") + '">' + it.rank + "</span>" +
      '<div class="item-body"><h2 class="item-title">' + escapeHtml(it.title) + "</h2>" +
      '<div class="item-meta"><span class="tag ' + tagCls + '">' + (isFin ? "财经" : "科技") + "</span>" +
      "<span>" + escapeHtml(it.source) + '</span><span class="meta-dot">·</span>' +
      '<span class="time">' + escapeHtml(meta) + "</span></div></div></a></li>"
    );
  }

  function render(listEl, items, filter) {
    var rows = items.filter(function (it) {
      return filter === "all" || it.category === filter;
    });
    listEl.innerHTML = rows.map(renderItem).join("");
    return rows.length;
  }

  function skeleton(el, n) {
    var html = "";
    for (var i = 0; i < (n || 6); i++) html += '<div class="skel-card"></div>';
    el.innerHTML = html;
  }

  ZW.news = { render: render, skeleton: skeleton, formatTime: formatTime, formatHeat: formatHeat };
})();
