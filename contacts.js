// 正式陳情管道。來源（2026-12-24 查證）：
// 環保局 24 小時專線、環境部 0800：屏東縣環保局官網 https://www.ptepb.gov.tw/ 頁尾（線上陳情頁 2026-12-30 查證）
// 1999 服務時間、計費與受理範圍：https://www.pthg.gov.tw/planra/cp.aspx?n=C241F9A7E29C5F92
(function () {
  var items = [
    { label: "屏東縣環保局公害陳情專線", href: "tel:087351928", text: "(08) 735-1928", note: "（24 小時）" },
    { label: "環境部公害陳情專線", href: "tel:0800066666", text: "0800-066-666", note: "（24 小時，免付費）" },
    { label: "屏東縣政府 1999 便民服務專線", href: "tel:1999", text: "1999", note: "（每日 08:00–22:00，限屏東縣境內撥打，需付通話費；主要是縣政諮詢，異味陳情建議先打上面兩支專線）" }
  ];
  var web = { label: "屏東縣環保局線上陳情", href: "https://www.ptepb.gov.tw/Message.aspx?n=80538E29C341F46F&sms=C32953E0EED9A871", text: "開啟線上陳情頁" };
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
