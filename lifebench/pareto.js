// Cost vs. pass^3 scatter with the Pareto frontier. Used by /lifebench/ and /lifebench/leaderboard/.
// LifebenchPareto.draw(svg, rows, lang): rows = [{ n: name, p3: pass^3, cost: CNY per round }], lang = "zh" | "en".
// Labels are placed automatically: each tries several spots around its dot and takes the one that
// overlaps least with dots, the frontier line, axes and labels already placed.
(function () {
  var NS = "http://www.w3.org/2000/svg";
  var W = 680, H = 400, L = 46, R = 664, T = 28, B = 350, X0 = Math.log10(0.7), X1 = Math.log10(300);
  var FS = 11.5;
  function x(c) { return L + (Math.log10(c) - X0) / (X1 - X0) * (R - L); }
  function y(p) { return B - p / 23 * (B - T); }
  var ctx = document.createElement("canvas").getContext("2d");
  function width(text, bold) {
    var fam = getComputedStyle(document.documentElement).getPropertyValue("--font") || "Outfit, sans-serif";
    ctx.font = (bold ? "600 " : "400 ") + FS + "px " + fam;
    return ctx.measureText(text).width;
  }
  function overlap(a, b) {
    var w = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1), h = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1);
    return w > 0 && h > 0 ? w * h : 0;
  }
  // segment -> a few small boxes along it, good enough for overlap scoring
  function segBoxes(x1, y1, x2, y2) {
    var out = [], n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 6));
    for (var i = 0; i <= n; i++) { var px = x1 + (x2 - x1) * i / n, py = y1 + (y2 - y1) * i / n; out.push({ x1: px - 2, x2: px + 2, y1: py - 2, y2: py + 2 }); }
    return out;
  }
  // candidate spots: [dx, dy(baseline), anchor, leader]
  var NEAR = [[9, 4, "start"], [-9, 4, "end"], [0, -10, "middle"], [0, 19, "middle"], [7, -7, "start"], [-7, -7, "end"], [7, 16, "start"], [-7, 16, "end"]];
  var FAR = [[26, 4, "start"], [-26, 4, "end"], [0, -26, "middle"], [0, 34, "middle"], [20, -20, "start"], [-20, -20, "end"], [20, 30, "start"], [-20, 30, "end"]];

  function draw(svg, rows, lang) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    function el(t, a, txt) { var e = document.createElementNS(NS, t); for (var k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; svg.appendChild(e); return e; }
    var zh = lang === "zh";
    [0, 5, 10, 15, 20, 23].forEach(function (p) {
      el("line", { x1: L, x2: R, y1: y(p), y2: y(p), stroke: "var(--line)", "stroke-width": 1 });
      el("text", { x: L - 8, y: y(p) + 4, "text-anchor": "end", "font-size": 11, fill: "var(--mute)" }, p);
    });
    [1, 3, 10, 30, 100, 300].forEach(function (c) {
      el("line", { x1: x(c), x2: x(c), y1: B, y2: B + 4, stroke: "var(--line-2)" });
      el("text", { x: x(c), y: B + 17, "text-anchor": "middle", "font-size": 11, fill: "var(--mute)" }, "¥" + c);
    });
    el("text", { x: R, y: B + 36, "text-anchor": "end", "font-size": 11, fill: "var(--mute)" }, zh ? "跑一轮的钱（对数刻度）" : "Cost per round (log scale)");
    el("text", { x: L - 30, y: T - 10, "font-size": 11, fill: "var(--mute)" }, "pass^3");

    var pts = rows.map(function (r) { return { n: r.n, p3: r.p3, cost: r.cost, cx: x(r.cost), cy: y(r.p3) }; });
    var front = pts.filter(function (a) { return !pts.some(function (b) { return b !== a && b.cost <= a.cost && b.p3 >= a.p3 && (b.cost < a.cost || b.p3 > a.p3); }); })
      .sort(function (a, b) { return a.cost - b.cost; });
    var obstacles = [];
    if (front.length > 1) {
      el("polyline", { points: front.map(function (p) { return p.cx + "," + p.cy; }).join(" "), fill: "none", stroke: "var(--blue)", "stroke-width": 1.5, "stroke-linejoin": "round", opacity: 0.7 });
      for (var i = 1; i < front.length; i++) obstacles = obstacles.concat(segBoxes(front[i - 1].cx, front[i - 1].cy, front[i].cx, front[i].cy));
    }
    pts.forEach(function (p) { obstacles.push({ x1: p.cx - 6, x2: p.cx + 6, y1: p.cy - 6, y2: p.cy + 6 }); });

    var leaders = svg.appendChild(document.createElementNS(NS, "g")); // under dots and labels
    pts.forEach(function (p) {
      var on = front.indexOf(p) >= 0;
      var c = el("circle", { cx: p.cx, cy: p.cy, r: 5, fill: on ? "var(--blue)" : "var(--mute)", stroke: "var(--bg)", "stroke-width": 2 });
      var t = document.createElementNS(NS, "title");
      t.textContent = zh ? p.n + "：pass^3 " + p.p3 + "/23，跑一轮 ¥" + p.cost : p.n + ": pass^3 " + p.p3 + "/23, ¥" + p.cost + " per round";
      c.appendChild(t);
    });

    // frontier labels first, then the rest from top to bottom
    var order = front.concat(pts.filter(function (p) { return front.indexOf(p) < 0; }).sort(function (a, b) { return b.p3 - a.p3 || a.cost - b.cost; }));
    order.forEach(function (p) {
      var on = front.indexOf(p) >= 0, w = width(p.n, on), best = null;
      NEAR.concat(FAR).forEach(function (s, idx) {
        var tx = p.cx + s[0], ty = p.cy + s[1];
        var x1 = s[2] === "start" ? tx : s[2] === "end" ? tx - w : tx - w / 2;
        var box = { x1: x1 - 2, x2: x1 + w + 2, y1: ty - 10, y2: ty + 3 };
        var score = idx * 0.5 + (idx >= NEAR.length ? 40 : 0);
        if (box.x1 < L - 4 || box.x2 > W - 2 || box.y1 < T - 14 || box.y2 > B - 1) score += 5000;
        obstacles.forEach(function (o) { score += overlap(box, o) * 4; });
        if (!best || score < best.score) best = { score: score, s: s, tx: tx, ty: ty, box: box, far: idx >= NEAR.length };
      });
      obstacles.push(best.box);
      if (best.far) {
        var bx = Math.max(best.box.x1, Math.min(p.cx, best.box.x2)), by = Math.max(best.box.y1, Math.min(p.cy, best.box.y2));
        var dx = bx - p.cx, dy = by - p.cy, d = Math.hypot(dx, dy) || 1;
        var l = document.createElementNS(NS, "line");
        [["x1", p.cx + dx / d * 7], ["y1", p.cy + dy / d * 7], ["x2", bx - dx / d * 2], ["y2", by - dy / d * 2], ["stroke", "var(--line-2)"], ["stroke-width", 1]].forEach(function (a) { l.setAttribute(a[0], a[1]); });
        leaders.appendChild(l);
      }
      el("text", { x: best.tx, y: best.ty, "text-anchor": best.s[2], "font-size": FS, fill: on ? "var(--ink)" : "var(--ink-2)", "font-weight": on ? 600 : 400 }, p.n);
    });
    return front;
  }

  // draw now, and again once web fonts have loaded (label widths change)
  function mount(svg, rows, lang) {
    draw(svg, rows, lang);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { draw(svg, rows, lang); });
  }
  window.LifebenchPareto = { draw: draw, mount: mount };
})();
