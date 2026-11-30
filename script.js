// Hero topo map: concentric contour lines around a peak, with a hut marker.
(function drawTopo() {
  const svg = document.getElementById("topo");
  if (!svg) return;
  const W = 1200, H = 700;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("preserveAspectRatio", "xMidYMid slice");
  const ns = "http://www.w3.org/2000/svg";

  // Deterministic pseudo-noise so the map is the same on every load.
  const wobble = (a, k) =>
    Math.sin(a * 3 + k * 0.7) * 0.09 +
    Math.sin(a * 5 - k * 0.4) * 0.05 +
    Math.cos(a * 2 + k * 1.3) * 0.07;

  const peaks = [
    { x: 930, y: 230, rings: 16, step: 26, stretch: 1.35 },
    { x: 1150, y: 620, rings: 8, step: 24, stretch: 1.1 },
  ];

  peaks.forEach((p, pi) => {
    for (let k = 1; k <= p.rings; k++) {
      const r = k * p.step;
      let d = "";
      const n = 90;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const rr = r * (1 + wobble(a, k + pi * 10) * Math.min(1, k / 4));
        const x = p.x + Math.cos(a) * rr * p.stretch;
        const y = p.y + Math.sin(a) * rr;
        d += (i ? "L" : "M") + x.toFixed(1) + "," + y.toFixed(1);
      }
      const path = document.createElementNS(ns, "path");
      path.setAttribute("d", d + "Z");
      if (k % 5 === 0) path.setAttribute("class", "index");
      svg.appendChild(path);
    }
  });

  // Hut marker on the shoulder of the main peak.
  const hx = 760, hy = 330;
  const ring = document.createElementNS(ns, "circle");
  ring.setAttribute("cx", hx); ring.setAttribute("cy", hy); ring.setAttribute("r", 16);
  ring.setAttribute("class", "hut-ring");
  const hut = document.createElementNS(ns, "path");
  hut.setAttribute("d", `M${hx - 8},${hy + 6} L${hx},${hy - 8} L${hx + 8},${hy + 6} Z`);
  hut.setAttribute("class", "hut-mark");
  svg.append(ring, hut);
})();

// Scoring sheet: build rows from the hut list, total them, remember scores locally.
(function scoring() {
  const table = document.getElementById("scoring");
  if (!table) return;
  const tbody = table.querySelector("tbody");
  const leader = document.getElementById("leader");
  const criteria = [...table.querySelectorAll("thead th")].slice(1, -1).map((th) => th.textContent);
  const huts = [...document.querySelectorAll(".hut h3")].map((h) => h.textContent);
  const KEY = "hut-trip-2027-scores";
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { saved = {}; }

  huts.forEach((hut) => {
    const tr = document.createElement("tr");
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = hut;
    tr.appendChild(th);
    criteria.forEach((c, ci) => {
      const td = document.createElement("td");
      const sel = document.createElement("select");
      sel.setAttribute("aria-label", `${hut}: ${c}`);
      sel.innerHTML = `<option value="">–</option>` + [1, 2, 3, 4, 5].map((v) => `<option>${v}</option>`).join("");
      sel.value = saved[hut]?.[ci] ?? "";
      sel.addEventListener("change", update);
      td.appendChild(sel);
      tr.appendChild(td);
    });
    const total = document.createElement("td");
    total.className = "total";
    tr.appendChild(total);
    tbody.appendChild(tr);
  });

  function update() {
    const data = {};
    let best = null;
    tbody.querySelectorAll("tr").forEach((tr) => {
      const hut = tr.querySelector("th").textContent;
      const vals = [...tr.querySelectorAll("select")].map((s) => s.value);
      data[hut] = vals;
      const filled = vals.filter(Boolean).map(Number);
      const sum = filled.reduce((a, b) => a + b, 0);
      tr.querySelector(".total").textContent = filled.length ? sum : "";
      tr.classList.remove("top");
      if (filled.length && (!best || sum > best.sum)) best = { hut, sum, tr };
      else if (best && filled.length && sum === best.sum) best.tie = true;
    });
    if (best) {
      if (!best.tie) best.tr.classList.add("top");
      leader.textContent = best.tie
        ? `Tied at the top with ${best.sum} points. Talk it through.`
        : `Leading: ${best.hut} with ${best.sum} points.`;
    } else {
      leader.textContent = "No scores yet.";
    }
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {}
  }

  document.getElementById("clear-scores").addEventListener("click", () => {
    tbody.querySelectorAll("select").forEach((s) => (s.value = ""));
    update();
  });

  update();
})();
