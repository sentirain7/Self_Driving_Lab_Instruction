/* 강의 자료 주차별 내려받기 수(2026-11-15 사용자 지시): 주차 이름 아래 괄호 안에 숫자를 보인다. 모든 강좌 쪽(lectures/<강좌>/)에 공통.
   무료 카운터 API(abacus.jasoncameron.dev, 가입 없음) — 네임스페이스 sentirain7.github.io, 키 = <강좌>-wNN(링크·칸의 data-k).
   그 주차 줄의 자료 링크(슬라이드 · 엑셀 · 실습 · 평가문항 등)를 누를 때마다 1 씩 센다.
   세지 않는 경우 — 자동화 브라우저 · 검색 로봇, 공개 주소가 아닌 곳(로컬 시험), 주인 브라우저(첫 화면 ?owner=on).
   서비스가 느리거나 멈출 때(11-15 실측: 조회 500 · 20 s 시간 초과)를 견디도록
   ① 마지막으로 받은 값을 이 브라우저에 두고 먼저 보인다 ② 보내지 못한 클릭은 이 브라우저에 쌓아 다음 방문에 다시 보낸다
   ③ 조회는 두 개씩 · 8 초 제한 · 세 번까지 다시 시도한다. */
(function () {
  var cells = Array.prototype.slice.call(document.querySelectorAll(".cnt[data-k]"));
  if (!cells.length) return;
  var URL_BASE = "https://abacus.jasoncameron.dev/", NS = "sentirain7.github.io";
  var CACHE = "dlc-v:", PEND = "dlc-pending";
  function st(fn) { try { return fn(localStorage); } catch (e) { return null; } }
  var owner = st(function (s) { return s.getItem("sdl-owner") === "1"; });
  var robot = navigator.webdriver || /bot|crawl|spider|slurp|headless|lighthouse|preview/i.test(navigator.userAgent);
  var count = location.hostname === NS && !robot && !owner;

  function show(key, v, keep) {
    cells.forEach(function (c) {
      if (c.dataset.k !== key) return;
      c.textContent = "(" + v.toLocaleString("en-US") + ")";
      c.hidden = false;
    });
    if (!keep) st(function (s) { s.setItem(CACHE + key, String(v)); });
  }
  function cached(key) { var v = st(function (s) { return s.getItem(CACHE + key); }); return v === null ? null : +v; }
  function pending() { var p = st(function (s) { return JSON.parse(s.getItem(PEND) || "{}"); }); return p || {}; }
  function setPending(p) { st(function (s) { s.setItem(PEND, JSON.stringify(p)); }); }

  function req(path, keepalive) {
    var ac = window.AbortController ? new AbortController() : null;
    var t = ac && setTimeout(function () { ac.abort(); }, 8000);
    return fetch(URL_BASE + path, { cache: "no-store", keepalive: !!keepalive, signal: ac ? ac.signal : undefined })
      .then(function (r) {
        if (t) clearTimeout(t);
        if (r.status === 404 && path.indexOf("get/") === 0) return { value: 0 };
        return r.ok ? r.json() : Promise.reject(r.status);
      })
      .then(function (j) { return typeof j.value === "number" ? j.value : Promise.reject("value"); });
  }
  function retry(fn, n) {
    return fn().catch(function (e) {
      if (n <= 0) throw e;
      return new Promise(function (ok) { setTimeout(ok, 1500 + Math.random() * 2000); }).then(function () { return retry(fn, n - 1); });
    });
  }
  /* 보내지 못한 클릭 한 건을 보낸다 → 성공하면 대기 수를 줄이고 값을 갱신 */
  function sendHit(key, keepalive) {
    return req("hit/" + NS + "/" + key, keepalive).then(function (v) {
      var p = pending(); if (p[key] > 0) { p[key] -= 1; if (!p[key]) delete p[key]; setPending(p); }
      show(key, v); return v;
    });
  }

  var keys = [];
  cells.forEach(function (c) {
    var k = c.dataset.k, v = cached(k);
    if (keys.indexOf(k) < 0) keys.push(k);
    if (v !== null) show(k, v + (pending()[k] || 0), true);
  });

  /* 주차별 처리: 쌓인 클릭이 있으면 먼저 보내고(최대 20 건), 없으면 값만 읽는다. 두 개씩 차례로. */
  var queue = keys.slice();
  function work() {
    var k = queue.shift(); if (!k) return Promise.resolve();
    var n = count ? Math.min(pending()[k] || 0, 20) : 0, chain = Promise.resolve();
    for (var i = 0; i < n; i++) chain = chain.then(function () { return sendHit(k); });
    return chain.then(function () { return n ? null : retry(function () { return req("get/" + NS + "/" + k); }, 3).then(function (v) { show(k, v + (pending()[k] || 0)); }); })
      .catch(function () {}).then(work);
  }
  work(); work();

  document.addEventListener("click", function (ev) {
    var a = ev.target.closest && ev.target.closest("a[data-k]");
    if (!a || !count) return;
    var key = a.dataset.k, p = pending();
    p[key] = (p[key] || 0) + 1; setPending(p);
    var base = cached(key); show(key, (base === null ? 0 : base) + p[key], true);
    sendHit(key, true).catch(function () {});
  });
})();
