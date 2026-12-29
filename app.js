(function () {
  "use strict";
  var CFG = window.AIR_CONFIG;
  var PT = window.PT; // 屏東縣界與各鄉鎮市範圍（pingtung.js）
  var CELL_ZOOM = 11; // 縮得比這小時，500 公尺方格看不見，改畫圓點、收起風向和空品
  var TYPE = { livestock: "糞便或飼料發酵味", burning: "燒焦味", chemical: "化學刺鼻味", garbage: "腐敗酸臭味", other: "其他" };
  var LEVEL = { 1: "第 1 級：居民觀測", 2: "第 2 級：多人交叉支持", 3: "第 3 級：主管機關有公開紀錄" };
  var picked = null, pickMarker = null, tsId = null, tsToken = "";
  var $ = function (id) { return document.getElementById(id); };

  var map = new maplibregl.Map({
    container: "map",
    style: "https://tiles.openfreemap.org/styles/liberty",
    bounds: PT.bbox, fitBoundsOptions: { padding: 16 },
    maxBounds: [[PT.bbox[0] - 3, PT.bbox[1] - 1], [PT.bbox[2] + 3, PT.bbox[3] + 1]]
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
  var overlayMarkers = [];

  function inBounds(lat, lng) {
    // 與後端 grid.ts 相同：縣界內，或離縣界 150 公尺以內
    var kx = 111320 * Math.cos(22.67 * Math.PI / 180), ky = 111320, near = false;
    for (var r = 0; r < PT.rings.length; r++) {
      var ring = PT.rings[r], inside = false;
      for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        var a = ring[i], b = ring[j];
        if ((a[1] > lat) !== (b[1] > lat) && lng < (b[0] - a[0]) * (lat - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
        var ax = (a[0] - lng) * kx, ay = (a[1] - lat) * ky, dx = (b[0] - a[0]) * kx, dy = (b[1] - a[1]) * ky;
        var len = dx * dx + dy * dy, t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
        if (Math.sqrt(Math.pow(ax + t * dx, 2) + Math.pow(ay + t * dy, 2)) <= 150) near = true;
      }
      if (inside) return true;
    }
    return near;
  }
  function api(path, opts) { return fetch(CFG.API_BASE + path, opts); }

  // ---------- 方格圖層 ----------
  function aggregate(cells) {
    var m = {};
    cells.forEach(function (c) {
      var a = m[c.grid_id] || (m[c.grid_id] = { grid_id: c.grid_id, bounds: c.bounds, count: 0, sum: 0, level: 1, top: null });
      a.count += c.count; a.sum += c.avg_intensity * c.count;
      a.level = Math.max(a.level, (c.evidence_level === 3 && !(window.AIR_CONFIG || {}).ENABLE_LEVEL3) ? 2 : c.evidence_level);
      a.top = c.top_type || a.top; // 來源未滿 3 個時後端不給類型
    });
    return Object.keys(m).map(function (k) {
      var a = m[k]; a.avg = Math.round((a.sum / a.count) * 10) / 10;
      return a;
    });
  }
  function toGeoJSON(list) {
    return { type: "FeatureCollection", features: list.map(function (a) {
      var b = a.bounds;
      return { type: "Feature", properties: { avg: a.avg, count: a.count, top: a.top || "" }, geometry: { type: "Polygon",
        coordinates: [[[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]], [b[0], b[1]]]] } };
    }) };
  }
  function toDots(list) { // 圓點放在方格中心，不比方格更精確
    return { type: "FeatureCollection", features: list.map(function (a) {
      var b = a.bounds;
      return { type: "Feature", properties: { avg: a.avg, count: a.count, top: a.top || "" },
        geometry: { type: "Point", coordinates: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] } };
    }) };
  }
  function ensureLayers() {
    if (map.getSource("grid")) return;
    var color = ["interpolate", ["linear"], ["get", "avg"], 1, "#ffe9a8", 3, "#ffb347", 5, "#e4572e"];
    map.addSource("county", { type: "geojson", data: { type: "Feature", properties: {},
      geometry: { type: "MultiLineString", coordinates: PT.rings } } });
    map.addLayer({ id: "county-line", type: "line", source: "county", paint: { "line-color": "#1f6f54", "line-width": 1.5, "line-opacity": 0.7 } });
    map.addSource("grid", { type: "geojson", data: toGeoJSON([]) });
    map.addSource("dots", { type: "geojson", data: toDots([]) });
    map.addLayer({ id: "grid-fill", type: "fill", source: "grid", minzoom: CELL_ZOOM, paint: { "fill-color": color, "fill-opacity": 0.6 } });
    // line-dasharray 不支援依資料變化，單一回報（虛線）和多筆（實線）分兩層畫
    map.addLayer({ id: "grid-line-one", type: "line", source: "grid", minzoom: CELL_ZOOM, filter: ["==", ["get", "count"], 1],
      paint: { "line-color": "#6b3d00", "line-width": 1.5, "line-dasharray": [2, 2] } });
    map.addLayer({ id: "grid-line", type: "line", source: "grid", minzoom: CELL_ZOOM, filter: [">", ["get", "count"], 1],
      paint: { "line-color": "#6b3d00", "line-width": 1.5 } });
    map.addLayer({ id: "grid-dot", type: "circle", source: "dots", maxzoom: CELL_ZOOM,
      paint: { "circle-color": color, "circle-radius": 7, "circle-stroke-color": "#6b3d00", "circle-stroke-width": 1.5 } });
  }
  function fillTable(list) {
    var tb = $("grid-table"); tb.textContent = "";
    list.forEach(function (a) {
      var tr = document.createElement("tr");
      [a.grid_id, "合併顯示", a.count, a.avg, TYPE[a.top] || "來源未滿 3 個，不公開", LEVEL[a.level]].forEach(function (v) {
        var td = document.createElement("td"); td.textContent = v; tr.append(td);
      });
      tb.append(tr);
    });
  }
  function loadGrid() {
    var hours = $("range").value;
    $("map-status").textContent = "載入中…";
    api("/grid?hours=" + hours).then(function (r) { return r.json(); }).then(function (j) {
      var list = aggregate(j.cells || []);
      ensureLayers(); map.getSource("grid").setData(toGeoJSON(list)); map.getSource("dots").setData(toDots(list));
      fillTable(list);
      $("map-status").textContent = list.length ? "共 " + list.length + " 個方格有回報。" : "這段時間還沒有回報。沒有回報不代表沒有異味。";
    }).catch(function () { $("map-status").textContent = "暫時無法載入資料，請稍後再試。"; });
  }
  map.on("load", function () { ensureLayers(); loadGrid(); loadWeather(); });
  map.on("click", "grid-fill", function (e) { // 圓點不跳視窗：全縣畫面點下去是放大
    var p = e.features[0].properties;
    new maplibregl.Popup().setLngLat(e.lngLat).setText("回報 " + p.count + " 筆，平均強度 " + p.avg +
      (p.top ? "，最多人選：" + TYPE[p.top] : "")).addTo(map);
  });

  // ---------- 鄉鎮市 ----------
  PT.towns.forEach(function (t, i) {
    var o = document.createElement("option"); o.value = i; o.textContent = t.n; $("town").append(o);
  });
  $("town").addEventListener("change", function () {
    var t = PT.towns[$("town").value];
    // 山區鄉鎮範圍大，至少放大到看得見方格和風向
    if (t) map.fitBounds(t.b, { padding: 16, maxZoom: 13, animate: false });
    else map.fitBounds(PT.bbox, { padding: 16, animate: false });
    if (t && map.getZoom() < CELL_ZOOM) map.setZoom(CELL_ZOOM);
  });
  function zoomClass() {
    var far = map.getZoom() < CELL_ZOOM;
    $("map").classList.toggle("far", far); $("zoom-hint").hidden = !far;
  }
  map.on("zoom", zoomClass); zoomClass();
  $("range").addEventListener("change", loadGrid);

  // ---------- 風向與空品 ----------
  function clearOverlays() { overlayMarkers.forEach(function (m) { m.remove(); }); overlayMarkers = []; }
  function loadWeather() {
    clearOverlays();
    api("/weather").then(function (r) { return r.json(); }).then(function (w) {
      if ($("wind").checked) (w.wind.stations || []).forEach(function (s) {
        if (s.windDirection == null || !(s.windSpeed > 0.5)) return; // 靜風或缺測不畫
        if (!(Date.now() - new Date(s.obsTime).getTime() < 2 * 3600 * 1000)) return; // 觀測超過 2 小時（測站停擺）不畫
        var el = document.createElement("div"); el.className = "wind-arrow";
        el.textContent = "↑";
        el.setAttribute("role", "img");
        el.setAttribute("aria-label", s.name + " 測站風向 " + s.windDirection + " 度，風速 " + s.windSpeed + " 公尺／秒");
        el.title = s.name + "：風向 " + s.windDirection + "°（來向），風速 " + s.windSpeed + " m/s，" + (s.obsTime || "");
        // 角度要交給 MapLibre：自己寫 el.style.transform 會被定位蓋掉（箭頭全部指北）；alignment=map 讓地圖轉動時箭頭跟著轉
        overlayMarkers.push(new maplibregl.Marker({ element: el, rotation: (s.windDirection + 180) % 360, rotationAlignment: "map" }).setLngLat([s.lng, s.lat]).addTo(map));
      });
      if ($("aqi").checked) (w.aqi.sites || []).forEach(function (s) {
        if (s.aqi == null || s.lat == null) return;
        var el = document.createElement("div"); el.className = "aqi-dot"; el.textContent = s.aqi;
        el.setAttribute("role", "img"); el.setAttribute("aria-label", s.name + " 測站 AQI " + s.aqi + (s.status ? "，" + s.status : ""));
        el.title = s.name + "：AQI " + s.aqi + (s.status ? "（" + s.status + "）" : "") + "，PM2.5 " + (s.pm25 == null ? "—" : s.pm25);
        overlayMarkers.push(new maplibregl.Marker({ element: el }).setLngLat([s.lng, s.lat]).addTo(map));
      });
    }).catch(function () {});
  }
  $("wind").addEventListener("change", loadWeather);
  $("aqi").addEventListener("change", loadWeather);

  // ---------- 選位置 ----------
  function setPos(lat, lng) {
    if (!inBounds(lat, lng)) {
      picked = null; $("pos-text").textContent = "這個位置不在屏東縣，無法回報。"; return;
    }
    picked = { lat: lat, lng: lng };
    $("pos-text").textContent = "已選擇位置（公開只顯示約 500 公尺方格；精確座標保留約 7 天後刪除）。";
    if (pickMarker) pickMarker.remove();
    pickMarker = new maplibregl.Marker({ color: "#1f6f54" }).setLngLat([lng, lat]).addTo(map);
  }
  map.on("click", function (e) {
    if (map.getZoom() < CELL_ZOOM) { // 全縣畫面點一下可能差好幾公里，先放大再選
      map.jumpTo({ center: e.lngLat, zoom: 14 });
      $("pos-text").textContent = "地圖已放大，請再點一次你聞到味道的位置。"; return;
    }
    setPos(e.lngLat.lat, e.lngLat.lng); // 點方格也可選位置；彈窗只是附帶資訊
  });
  $("geo").addEventListener("click", function () {
    if (!navigator.geolocation) { $("pos-text").textContent = "此裝置不支援定位，請改在地圖上點選。"; return; }
    $("pos-text").textContent = "定位中…";
    navigator.geolocation.getCurrentPosition(function (p) {
      setPos(p.coords.latitude, p.coords.longitude); map.easeTo({ center: [p.coords.longitude, p.coords.latitude], zoom: 14 });
    }, function () { $("pos-text").textContent = "無法取得定位，請改在地圖上點選。"; }, { enableHighAccuracy: false, timeout: 10000 });
  });

  // ---------- 時間預設 ----------
  function nowLocalValue() {
    var d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16);
  }
  $("when").value = nowLocalValue(); $("when").max = nowLocalValue();

  // ---------- Turnstile ----------
  function renderTurnstile() {
    if (!window.turnstile) { setTimeout(renderTurnstile, 300); return; }
    tsId = window.turnstile.render("#ts", { sitekey: CFG.TURNSTILE_SITEKEY, callback: function (t) { tsToken = t; },
      "expired-callback": function () { tsToken = ""; }, language: "zh-tw" });
  }
  renderTurnstile();

  // ---------- 送出 ----------
  function err(msg) { var e = $("form-error"); e.textContent = msg; e.hidden = !msg; if (msg) e.scrollIntoView({ block: "nearest" }); }
  function val(name) { var r = document.querySelector('input[name="' + name + '"]:checked'); return r ? r.value : null; }
  var pending = null;
  $("form").addEventListener("submit", function (ev) {
    ev.preventDefault(); err("");
    if (!picked) return err("請先選擇位置：按「使用我的位置」或在地圖上點一下。");
    if (!val("type")) return err("請選擇氣味類型。");
    if (!val("intensity")) return err("請選擇強度。");
    var t = new Date($("when").value).getTime() / 1000;
    if (!isFinite(t)) return err("請填寫時間。");
    if (!tsToken) return err("請先完成機器人驗證。");
    pending = { lat: picked.lat, lng: picked.lng, odor_type: val("type"), intensity: Number(val("intensity")),
      note: $("note").value, observed_at: Math.min(Math.floor(t), Math.floor(Date.now() / 1000)), turnstile_token: tsToken };
    $("cf-body").textContent = "氣味：" + TYPE[pending.odor_type] + "；強度：" + pending.intensity + "／5；時間：" + $("when").value.replace("T", " ") + "。";
    $("confirm").showModal();
  });
  $("cf-cancel").addEventListener("click", function () { $("confirm").close(); });
  $("cf-ok").addEventListener("click", function () {
    var btn = $("cf-ok"); btn.disabled = true;
    api("/report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(pending) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) {
        $("confirm").close(); btn.disabled = false;
        if (!x.ok) { err(x.j.error || "送出失敗，請稍後再試。"); if (window.turnstile) window.turnstile.reset(tsId); tsToken = ""; return; }
        $("receipt").textContent = x.j.receipt; $("done").showModal();
        $("form").reset(); $("when").value = nowLocalValue(); picked = null; $("pos-text").textContent = "尚未選擇位置";
        if (pickMarker) { pickMarker.remove(); pickMarker = null; }
        if (window.turnstile) window.turnstile.reset(tsId); tsToken = "";
        loadGrid();
      }).catch(function () { $("confirm").close(); btn.disabled = false; err("連線失敗，請稍後再試。"); });
  });
  $("dn-close").addEventListener("click", function () { $("done").close(); });
})();
