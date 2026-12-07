(function () {
  "use strict";
  var ZW = (window.ZW = window.ZW || {});

  function cfg() {
    return window.ZHAOWEN_CONFIG || {};
  }

  function urlBase64ToUint8Array(base64String) {
    var padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    var base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    var raw = window.atob(base64);
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  function isStandalone() {
    return (
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true
    );
  }

  function isIOS() {
    return (
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
    );
  }

  function supported() {
    return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  }

  function ready() {
    return navigator.serviceWorker.ready;
  }

  function current() {
    if (!supported()) return Promise.resolve(null);
    return ready().then(function (reg) {
      return reg.pushManager.getSubscription();
    });
  }

  function subscribe() {
    if (!supported()) return Promise.reject(new Error("当前浏览器不支持推送"));
    if (!cfg().VAPID_PUBLIC_KEY) return Promise.reject(new Error("尚未配置推送公钥，见 README"));
    return Notification.requestPermission().then(function (perm) {
      if (perm !== "granted") throw new Error("没有获得通知权限");
      return ready().then(function (reg) {
        return reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(cfg().VAPID_PUBLIC_KEY)
        });
      });
    });
  }

  function unsubscribe() {
    return current().then(function (sub) {
      return sub ? sub.unsubscribe() : null;
    });
  }

  ZW.push = {
    supported: supported,
    isStandalone: isStandalone,
    isIOS: isIOS,
    current: current,
    subscribe: subscribe,
    unsubscribe: unsubscribe
  };
})();
