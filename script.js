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

// Ambient soundscape: wind, a brook and occasional birdsong, synthesized with Web Audio.
// Browsers only allow sound after a user gesture, so we try on load and otherwise
// start on the first click, tap or key press. The visitor's choice is remembered.
(function soundscape() {
  const btn = document.getElementById("sound-toggle");
  const label = document.getElementById("sound-label");
  if (!btn || !(window.AudioContext || window.webkitAudioContext)) { if (btn) btn.hidden = true; return; }
  const PREF = "hut-trip-2027-sound";
  let wantOn = true;
  try { wantOn = localStorage.getItem(PREF) !== "off"; } catch {}
  let ctx = null, master = null, on = false, birdTimer = null;

  function noiseBuffer(type) {
    const len = ctx.sampleRate * 6, buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (type === "brown") { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
      }
    }
    return buf;
  }
  function loop(buf) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; }
  function lfo(rate, depth, target) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = rate; g.gain.value = depth; o.connect(g).connect(target); o.start();
  }

  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    const brown = noiseBuffer("brown"), white = noiseBuffer("white");

    // Wind: low rumble that swells and fades.
    const windF = ctx.createBiquadFilter(); windF.type = "lowpass"; windF.frequency.value = 420;
    const windG = ctx.createGain(); windG.gain.value = 0.45;
    loop(brown).connect(windF).connect(windG).connect(master);
    lfo(0.06, 220, windF.frequency); lfo(0.045, 0.25, windG.gain);

    // Brook: two bands of filtered noise with quick flutter.
    [[1800, 0.035, 0.9], [650, 0.05, 0.37]].forEach(([freq, vol, rate]) => {
      const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq; f.Q.value = 0.9;
      const g = ctx.createGain(); g.gain.value = vol;
      loop(white).connect(f).connect(g).connect(master);
      lfo(rate, vol * 0.5, g.gain); lfo(rate * 3.1, freq * 0.15, f.frequency);
    });
  }

  function chirp(t, f0, f1, dur, pan) {
    const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    o.type = "sine";
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.045, t + dur * 0.2); g.gain.linearRampToValueAtTime(0, t + dur);
    if (p) { p.pan.value = pan; o.connect(g).connect(p).connect(master); } else o.connect(g).connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function birdsong() {
    if (!on) return;
    const notes = 2 + Math.floor(Math.random() * 4), pan = Math.random() * 1.6 - 0.8;
    const base = 2400 + Math.random() * 2000;
    let t = ctx.currentTime + 0.05;
    for (let i = 0; i < notes; i++) {
      const dur = 0.07 + Math.random() * 0.12, f0 = base * (0.85 + Math.random() * 0.4);
      chirp(t, f0, f0 * (Math.random() < 0.5 ? 0.75 : 1.3), dur, pan);
      t += dur + 0.04 + Math.random() * 0.08;
    }
    birdTimer = setTimeout(birdsong, 2500 + Math.random() * 6500);
  }

  function fade(to, secs) {
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(to, t + secs);
  }
  function render() {
    btn.setAttribute("aria-pressed", String(on));
    label.textContent = on ? "Mute ambient soundscape" : "Enable ambient soundscape";
  }
  async function start() {
    if (!ctx) build();
    try { await ctx.resume(); } catch {}
    if (ctx.state !== "running") return;
    if (on) return;
    on = true; fade(0.8, 3); clearTimeout(birdTimer); birdTimer = setTimeout(birdsong, 1500); render();
  }
  function stop() {
    on = false; clearTimeout(birdTimer); render();
    if (ctx) { fade(0, 0.8); setTimeout(() => { if (!on) ctx.suspend(); }, 900); }
  }
  function save(v) { try { localStorage.setItem(PREF, v); } catch {} }

  btn.addEventListener("click", () => {
    if (on) { wantOn = false; save("off"); stop(); } else { wantOn = true; save("on"); start(); }
  });
  const firstGesture = (e) => {
    if (btn.contains(e.target)) return;
    ["pointerdown", "keydown", "touchstart"].forEach((ev) => removeEventListener(ev, firstGesture, true));
    if (wantOn) start();
  };
  ["pointerdown", "keydown", "touchstart"].forEach((ev) => addEventListener(ev, firstGesture, true));

  render();
  if (wantOn) start(); // succeeds only where the browser permits autoplay
})();

// Easter egg: press "b" to send a bear strolling across the bottom of the page.
(function bearWalk() {
  const bear = document.getElementById("bear");
  if (!bear || !bear.animate) return;
  let walking = false;
  addEventListener("keydown", (e) => {
    if (e.key !== "b" && e.key !== "B") return;
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || walking) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    walking = true;
    bear.hidden = false;
    const w = bear.getBoundingClientRect().width;
    const distance = innerWidth + w * 2;
    const walk = bear.animate(
      [{ transform: `translateX(${-w}px)` }, { transform: `translateX(${innerWidth + w}px)` }],
      { duration: (distance / 110) * 1000, easing: "linear" }
    );
    walk.onfinish = walk.oncancel = () => { bear.hidden = true; walking = false; };
  });
})();
