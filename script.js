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
        ? `Tie detected at ${best.sum} points. Recommend we take this offline and circle back.`
        : `Current front-runner: ${best.hut} (${best.sum} points). Recommend we socialize this with stakeholders.`;
    } else {
      leader.textContent = "No KPI data captured to date.";
    }
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {}
  }

  document.getElementById("clear-scores").addEventListener("click", () => {
    tbody.querySelectorAll("select").forEach((s) => (s.value = ""));
    update();
  });

  update();
})();
