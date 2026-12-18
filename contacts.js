// 正式陳情管道。電話與網址來源：屏東縣環保局官網 https://www.ptepb.gov.tw/（2026-12-18 查證）
// 標示「待查」者表示尚未找到官方來源，請勿自行猜測填入。
(function () {
  var items = [
    { label: "1999（市民熱線）", href: "tel:1999", text: "1999", note: "（屏東縣是否提供 1999 受理環境陳情：待查）" },
    { label: "環境部公害陳情專線", href: "tel:0800066666", text: "0800-066-666", note: "" },
    { label: "屏東縣環保局公害陳情專線", href: "tel:087351928", text: "(08) 735-1928", note: "（24 小時；局本部 (08) 735-1911）" }
  ];
  var web = { label: "屏東縣環保局網站（含線上陳情入口）", href: "https://www.ptepb.gov.tw/", text: "www.ptepb.gov.tw" };
  document.querySelectorAll(".contacts-slot").forEach(function (slot) {
    var ul = document.createElement("ul");
    ul.className = "contacts";
    items.forEach(function (i) {
      var li = document.createElement("li");
      li.append(i.label + "：");
      var a = document.createElement("a"); a.href = i.href; a.textContent = i.text; li.append(a);
      if (i.note) li.append(" " + i.note);
      ul.append(li);
    });
    var li = document.createElement("li");
    li.append(web.label + "：");
    var a = document.createElement("a"); a.href = web.href; a.textContent = web.text; a.rel = "noopener"; li.append(a);
    ul.append(li);
    slot.append(ul);
  });
})();
