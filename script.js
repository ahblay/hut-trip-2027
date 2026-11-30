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

// Easter eggs: press "h" for a group of hikers walking right to left, "b" for a bear
// walking left to right. If the hikers are out when the bear appears, they turn and run.
// Press "h" again while they run and the slowest hiker falls behind and is caught.
(function wildlife() {
  const bear = document.getElementById("bear");
  const hikers = document.getElementById("hikers");
  const hikerSvg = document.getElementById("hikers-svg");
  if (!bear || !hikers || !bear.animate) return;

  // Three hikers facing left. Ground line is y = 134. The last one is the straggler.
  const crew = [
    { x: 0,   s: 1,    jacket: "#d8402f", sleeve: "#a8301f", pants: "#3b4a5a", pantsBack: "#2c3845", pack: "#2e6f8e", hat: "#c9a86a", d: 0 },
    { x: 66,  s: 0.93, jacket: "#f2b134", sleeve: "#c98d1c", pants: "#5a4636", pantsBack: "#45352a", pack: "#4c8a3e", hat: "#2f4f6f", d: -0.25 },
    { x: 132, s: 0.97, jacket: "#3e7487", sleeve: "#2d5868", pants: "#2a2a2a", pantsBack: "#1a1a1a", pack: "#b5622d", hat: "#7a9a3a", d: -0.5 },
  ];
  const STRAGGLER = 2;
  const leg = (cls, fill, delay) => `<g class="h-limb ${cls}" style="animation-delay:${delay}s">
      <rect x="25" y="80" width="10" height="46" rx="3" fill="${fill}"/>
      <path d="M20 124 h16 v8 h-17 q-3 0 -3 -3 q0 -5 4 -5 z" fill="#3a2a1e"/></g>`;
  const arm = (cls, fill, delay) => `<g class="h-limb ${cls}" style="animation-delay:${delay}s">
      <rect x="25" y="47" width="8" height="30" rx="4" fill="${fill}"/>
      <line x1="29" y1="74" x2="17" y2="134" stroke="#4a4f55" stroke-width="2" stroke-linecap="round"/>
      <circle cx="29" cy="77" r="3.6" fill="#e8b98f"/></g>`;
  const hatPath = (fill) => `<path d="M19 23 Q20 10 29 10 Q37.5 10 37.5 23 Z" fill="${fill}"/><ellipse cx="28" cy="23" rx="14" ry="3.4" fill="${fill}"/>`;
  const hikerMarkup = (h, i, extra = "") => `
    <g data-i="${i}" transform="translate(${h.x},${(134 * (1 - h.s)).toFixed(1)}) scale(${h.s})">
     <g class="h-hiker">
      ${leg("h-l2", h.pantsBack, h.d)}
      ${arm("h-a2", h.sleeve, h.d)}
      <g class="h-body" style="animation-delay:${h.d}s">
        <rect x="36" y="38" width="15" height="36" rx="4" fill="${h.pack}"/>
        <rect x="37" y="33" width="13" height="7" rx="3.5" fill="#d9cdb4"/>
        <rect x="20" y="42" width="20" height="42" rx="6" fill="${h.jacket}"/>
        <circle cx="28" cy="30" r="10" fill="#e8b98f"/>
        <circle cx="18.6" cy="32" r="2.4" fill="#e8b98f"/>
        <circle cx="23" cy="28.5" r="1.5" fill="#2a1a10"/>
        ${hatPath(h.hat)}
        <text class="h-alert" x="28" y="4" text-anchor="middle" font-size="17" font-weight="800" fill="#d8402f" font-family="Archivo, sans-serif">!</text>${extra}
      </g>
      ${leg("h-l1", h.pants, h.d)}
      ${arm("h-a1", h.sleeve, h.d)}
     </g>
    </g>`;
  hikerSvg.innerHTML = crew.map(hikerMarkup).join("");
  const stragglerInGroup = hikerSvg.querySelector(`[data-i="${STRAGGLER}"]`);

  const ignore = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return true;
    const t = e.target;
    return !!(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)));
  };
  const xOf = (el) => new DOMMatrix(getComputedStyle(el).transform).m41;
  const stop = (anim) => { if (anim) { anim.onfinish = anim.oncancel = null; anim.cancel(); } };

  // ----- Bear -----
  let bearAnim = null, bearState = "off"; // off | walking | charging | chomping | leaving
  function bearHide() {
    stop(bearAnim);
    bear.hidden = true; bear.style.transform = "";
    bear.classList.remove("charging", "chomping");
    bearState = "off"; bearAnim = null;
    setTimeout(() => { if (bearState === "off") crowsReturn(); }, 600);
    scheduleMourners();
  }
  function bearWalkFrom(x0, speed) {
    const end = innerWidth + bear.getBoundingClientRect().width;
    bearAnim = bear.animate(
      [{ transform: `translateX(${x0}px)` }, { transform: `translateX(${end}px)` }],
      { duration: Math.max(300, ((end - x0) / speed) * 1000), easing: "linear", fill: "forwards" }
    );
    bearAnim.onfinish = bearHide;
  }
  function bearGo() {
    if (bearState !== "off") return;
    bearState = "walking";
    crowsScatter();
    mournersFlee();
    bear.hidden = false;
    bearWalkFrom(-bear.getBoundingClientRect().width, 110);
  }

  // ----- Hikers -----
  let hikerAnim = null, hikerState = "off"; // off | walking | startled | running
  let straggleQueued = false, straggling = false;
  function hikersDone() {
    stop(hikerAnim);
    hikers.hidden = true; hikers.style.transform = "";
    hikers.classList.remove("startled", "running");
    stragglerInGroup.style.visibility = "";
    hikerState = "off"; hikerAnim = null; straggleQueued = false;
    scheduleMourners();
  }
  function hikersGo() {
    if (hikerState !== "off" || straggling) return;
    hikerState = "walking";
    hikers.hidden = false;
    const w = hikers.getBoundingClientRect().width;
    hikerAnim = hikers.animate(
      [{ transform: `translateX(${innerWidth}px)` }, { transform: `translateX(${-w}px)` }],
      { duration: ((innerWidth + w) / 90) * 1000, easing: "linear" }
    );
    hikerAnim.onfinish = hikersDone;
  }
  function hikersFlee() {
    if (hikerState !== "walking") return;
    hikerState = "startled";
    hikerAnim.pause();
    hikers.classList.add("startled");
    setTimeout(() => {
      const x = xOf(hikers);
      stop(hikerAnim);
      hikers.style.transform = `translateX(${x}px)`;
      hikers.classList.remove("startled");
      hikers.classList.add("running");
      hikerState = "running";
      hikerAnim = hikers.animate(
        [{ transform: `translateX(${x}px)` }, { transform: `translateX(${innerWidth + 20}px)` }],
        { duration: Math.max(900, ((innerWidth + 20 - x) / 320) * 1000), easing: "ease-in", fill: "forwards" }
      );
      hikerAnim.onfinish = hikersDone;
      if (straggleQueued) straggle();
    }, 550);
  }

  // ----- The straggler gets caught -----
  function straggle() {
    if (straggling || hikerState !== "running" || (bearState !== "walking")) return;
    straggling = true;
    const w = hikers.getBoundingClientRect().width;
    let sx = xOf(hikers);
    stragglerInGroup.style.visibility = "hidden";

    const el = document.createElement("div");
    el.className = "hikers running straggler";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = `<div class="hikers-inner"><svg viewBox="0 0 196 140" focusable="false">${hikerMarkup(crew[STRAGGLER], STRAGGLER)}</svg></div>`;
    el.style.transform = `translateX(${sx}px)`;
    document.body.appendChild(el);

    const bw = bear.getBoundingClientRect().width;
    let bx = xOf(bear);
    stop(bearAnim);
    bear.style.transform = `translateX(${bx}px)`;
    bear.classList.add("charging");
    bearState = "charging";

    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      sx += 55 * dt; bx += 300 * dt;
      el.style.transform = `translateX(${sx}px)`;
      bear.style.transform = `translateX(${bx}px)`;
      if (bx + bw * 0.93 >= sx + w * 0.2) return chomp(el, bx, bw);
      if (sx > innerWidth) { // got away after all
        el.remove(); straggling = false;
        bear.classList.remove("charging"); bearState = "leaving"; bearWalkFrom(bx, 110);
        return;
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ----- The sun finds this hilarious -----
  const sun = document.getElementById("sun");
  let laughTimer = null;
  function sunLaugh() {
    if (!sun) return;
    sun.classList.add("laughing");
    clearTimeout(laughTimer);
    laughTimer = setTimeout(() => sun.classList.remove("laughing"), 3000);
    const r = sun.getBoundingClientRect();
    if (r.bottom < 0) return; // scrolled out of view
    ["HA!", "HA HA!", "HA!", "HA HA HA!"].forEach((word, i) => {
      const ha = document.createElement("span");
      ha.className = "sun-ha";
      ha.setAttribute("aria-hidden", "true");
      ha.textContent = word;
      ha.style.fontSize = `${rand(18, 30).toFixed(0)}px`;
      ha.style.left = `${r.left + r.width * rand(0.05, 0.45)}px`;
      ha.style.top = `${r.top + r.height * rand(0.55, 0.8)}px`;
      document.body.appendChild(ha);
      ha.animate(
        [{ opacity: 0, transform: `translate(0,0) rotate(${rand(-15, 15)}deg) scale(.5)` },
         { opacity: 1, transform: `translate(-10px,-20px) rotate(${rand(-15, 15)}deg) scale(1)`, offset: 0.2 },
         { opacity: 0, transform: `translate(${-rand(40, 110)}px,${rand(40, 90)}px) rotate(${rand(-20, 20)}deg) scale(1)` }],
        { duration: 1600, delay: i * 550, easing: "ease-out", fill: "both" }
      ).onfinish = () => ha.remove();
    });
  }

  function chomp(el, bx, bw) {
    el.remove();
    sunLaugh();
    bear.classList.remove("charging");
    bear.classList.add("chomping");
    bearState = "chomping";
    const bh = bear.getBoundingClientRect().height;
    const mouthX = bx + bw * 0.9;

    const burst = document.createElement("div");
    burst.className = "chomp-burst";
    burst.setAttribute("aria-hidden", "true");
    burst.innerHTML = `<span class="chomp-word">CHOMP!</span><span class="chomp-note">Headcount forecast revised (\u22121)</span>`;
    burst.style.left = `${Math.min(innerWidth - 120, Math.max(120, mouthX))}px`;
    burst.style.bottom = `${bh + 10}px`;
    document.body.appendChild(burst);
    burst.animate(
      [{ opacity: 0, transform: "translateX(-50%) scale(.3)" }, { opacity: 1, transform: "translateX(-50%) scale(1.15)", offset: .15 },
       { opacity: 1, transform: "translateX(-50%) scale(1)", offset: .3 }, { opacity: 1, transform: "translateX(-50%) scale(1)", offset: .8 },
       { opacity: 0, transform: "translateX(-50%) scale(1) translateY(-14px)" }],
      { duration: 2400, easing: "ease-out" }
    ).onfinish = () => burst.remove();

    // A small puddle that stays until the page is reloaded.
    const puddle = document.createElement("div");
    puddle.className = "puddle";
    puddle.setAttribute("aria-hidden", "true");
    puddle.innerHTML = `<svg viewBox="-8 0 120 32" focusable="false">
      <path d="M8 18 C4 10 22 6 34 9 C44 3 62 5 70 10 C84 7 98 12 92 19 C96 26 76 28 62 25 C50 30 30 29 22 25 C10 27 2 23 8 18 Z" fill="#a3161a"/>
      <path d="M22 20 C24 15 40 13 52 15 C64 13 78 15 80 19 C70 23 40 24 22 20 Z" fill="#7e0f12" opacity=".55"/>
      <ellipse cx="42" cy="12.5" rx="11" ry="2.4" fill="#fff" opacity=".35"/>
      <circle cx="104" cy="21" r="3" fill="#a3161a"/><circle cx="-3" cy="15" r="2.2" fill="#a3161a"/></svg>`;
    const pw = bw * 0.5;
    puddle.style.width = `${pw}px`;
    puddle.style.left = `${mouthX - pw * 0.6}px`;
    document.body.appendChild(puddle);
    const spot = { cx: mouthX - pw * 0.6 + pw / 2, w: pw, crows: [], mourner: null };
    puddles.push(spot);
    awaitingMourner.push(spot);
    puddle.animate(
      [{ transform: "scale(.1, .2)", opacity: 0 }, { transform: "scale(1, 1)", opacity: 1 }],
      { duration: 1100, delay: 250, easing: "cubic-bezier(.2,.8,.3,1)", fill: "backwards" }
    );

    const hat = document.createElement("div");
    hat.className = "flying-hat";
    hat.setAttribute("aria-hidden", "true");
    hat.innerHTML = `<svg viewBox="12 8 32 20">${hatPath(crew[STRAGGLER].hat)}</svg>`;
    hat.style.left = `${mouthX - 18}px`;
    hat.style.bottom = `${bh * 0.6}px`;
    document.body.appendChild(hat);
    hat.animate(
      [{ transform: "translate(0,0) rotate(0)" }, { transform: "translate(50px,-150px) rotate(320deg)", offset: .45 },
       { transform: `translate(110px,${bh * 0.6 - 10}px) rotate(700deg)`, opacity: 1, offset: .9 },
       { transform: `translate(115px,${bh * 0.6 - 10}px) rotate(720deg)`, opacity: 0 }],
      { duration: 1800, easing: "cubic-bezier(.3,.6,.6,1)" }
    ).onfinish = () => hat.remove();

    setTimeout(() => {
      bear.classList.remove("chomping");
      bearState = "leaving";
      straggling = false;
      bearWalkFrom(bx, 110);
    }, 1300);
  }

  // ----- Crows gather on the puddles whenever the bear is away -----
  const puddles = [];
  const rand = (a, b) => a + Math.random() * (b - a);
  const crowSvg = (faceRight) => `<svg viewBox="0 0 60 44" focusable="false"><g${faceRight ? ' transform="translate(60,0) scale(-1,1)"' : ""}>
      <g class="crow-legs" stroke="#2b2b2b" stroke-width="1.6" stroke-linecap="round" fill="none">
        <path d="M29 31 L27 42 M24 42 L31 42"/><path d="M35 31 L35 42 M32 42 L38 42"/></g>
      <path d="M40 23 L58 29 L56 34 L38 30 Z" fill="#15171b"/>
      <ellipse cx="32" cy="25" rx="14" ry="9" fill="#1d1f24"/>
      <g class="crow-head"><circle cx="18" cy="17" r="7" fill="#1d1f24"/>
        <path d="M12.5 14.5 L2 18.5 L12.5 20.5 Z" fill="#3a3c42"/>
        <circle cx="15.8" cy="15.4" r="1.4" fill="#e6e6e6"/><circle cx="15.6" cy="15.4" r=".7" fill="#111"/></g>
      <g class="crow-wing"><path d="M25 21 Q38 13 51 24 Q40 29 27 27 Z" fill="#2a2d33"/></g>
    </g></svg>`;

  function landCrows(p) {
    const n = Math.random() < 0.5 ? 2 : 3;
    const cw = Math.max(26, Math.min(38, p.w * 0.4));
    for (let i = 0; i < n; i++) {
      const fromRight = Math.random() < 0.5;
      const faceRight = !fromRight;
      const tx = p.cx - cw / 2 + (i - (n - 1) / 2) * cw * 0.8 + rand(-4, 4);
      const x0 = tx + (fromRight ? 1 : -1) * (innerWidth * 0.45 + rand(0, 200));
      const y0 = innerHeight * rand(0.55, 0.9);
      const el = document.createElement("div");
      el.className = "crow flying";
      el.setAttribute("aria-hidden", "true");
      el.style.width = `${cw}px`;
      el.style.setProperty("--peck", `${rand(2.2, 4.2).toFixed(2)}s`);
      el.style.setProperty("--peck-delay", `${-rand(0, 3).toFixed(2)}s`);
      el.style.setProperty("--hop", `${rand(5, 9).toFixed(2)}s`);
      el.style.setProperty("--hop-delay", `${-rand(0, 6).toFixed(2)}s`);
      el.innerHTML = crowSvg(faceRight);
      document.body.appendChild(el);
      const crow = { el, faceRight, anim: null };
      crow.anim = el.animate(
        [{ transform: `translate(${x0}px, ${-y0}px)` },
         { transform: `translate(${(x0 + tx) / 2}px, ${-y0 * 0.5}px)`, offset: 0.55 },
         { transform: `translate(${tx + (fromRight ? 16 : -16)}px, -18px)`, offset: 0.88 },
         { transform: `translate(${tx}px, 0px)` }],
        { duration: rand(2400, 3600), delay: i * 380 + rand(0, 300), easing: "ease-out", fill: "both" }
      );
      crow.anim.onfinish = () => {
        el.style.transform = `translate(${tx}px, 0px)`;
        stop(crow.anim); crow.anim = null;
        el.classList.replace("flying", "landed");
      };
      p.crows.push(crow);
    }
  }
  function crowsReturn() { puddles.forEach((p) => { if (!p.crows.length && !p.mourner) landCrows(p); }); }
  function crowsScatter() { puddles.forEach(scatterCrows); }
  function scatterCrows(p) {
    p.crows.forEach(({ el, faceRight, anim }) => {
      const m = new DOMMatrix(getComputedStyle(el).transform);
      stop(anim);
      el.style.transform = `translate(${m.m41}px, ${m.m42}px)`;
      el.classList.remove("landed"); el.classList.add("flying");
      const dx = (faceRight ? 1 : -1) * (innerWidth * 0.5 + rand(0, 200));
      el.animate(
        [{ transform: `translate(${m.m41}px, ${m.m42}px)` },
         { transform: `translate(${m.m41 + dx * 0.25}px, ${m.m42 - 60}px)`, offset: 0.3 },
         { transform: `translate(${m.m41 + dx}px, ${-innerHeight}px)` }],
        { duration: rand(1300, 1900), delay: rand(0, 250), easing: "ease-in", fill: "both" }
      ).onfinish = () => el.remove();
    });
    p.crows = [];
  }

  // ----- About 10 s after the bear and the hikers have gone, the victim's partner comes back -----
  const PARTNER = 1;
  const awaitingMourner = [], mourners = [];
  let mournTimer = null;
  function scheduleMourners() {
    clearTimeout(mournTimer);
    if (!awaitingMourner.length || bearState !== "off" || hikerState !== "off") return;
    mournTimer = setTimeout(() => {
      if (bearState !== "off" || hikerState !== "off") return; // rescheduled once they leave again
      awaitingMourner.splice(0).forEach((p, i) => setTimeout(() => mournerGo(p), i * 5000));
    }, 10000);
  }

  // Standing (concerned) and sitting (weeping) poses, both facing left. Ground line is y = 134.
  const mournerMarkup = (h) => {
    const s = h.s, dy = (134 * (1 - s)).toFixed(1);
    const worry = `
        <path d="M20.4 24.4 L25.6 25.8" stroke="#2a1a10" stroke-width="1.3" stroke-linecap="round"/>
        <path d="M20.6 37 q2.6 -2.2 5.2 0" stroke="#7a4a30" stroke-width="1.3" fill="none" stroke-linecap="round"/>
        <text class="m-q" x="30" y="4" text-anchor="middle" font-size="17" font-weight="800" fill="#2f4f6f" font-family="Archivo, sans-serif">?</text>`;
    const limb = (d, fill, w) => `<path d="${d}" fill="none" stroke="${fill}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
    const boot = `<path d="M20 124 h16 v8 h-17 q-3 0 -3 -3 q0 -5 4 -5 z" fill="#3a2a1e" transform="translate(-30,0)"/>`;
    return `
    <g class="m-stand">${hikerMarkup({ ...h, x: 0 }, PARTNER, worry)}</g>
    <g class="m-sit" transform="translate(14,${dy}) scale(${s})">
      ${limb("M35 127 L11 103 L7 128", h.pantsBack, 10)}<g transform="translate(3,0)">${boot}</g>
      <g transform="rotate(-20 30 126)"><g class="m-sob">
        <rect x="36" y="82" width="15" height="36" rx="4" fill="${h.pack}"/>
        <rect x="37" y="77" width="13" height="7" rx="3.5" fill="#d9cdb4"/>
        ${limb("M33 90 L23 96 L21 81", h.sleeve, 8)}
        <rect x="20" y="86" width="20" height="42" rx="6" fill="${h.jacket}"/>
        <circle cx="28" cy="74" r="10" fill="#e8b98f"/>
        <circle cx="18.6" cy="76" r="2.4" fill="#e8b98f"/>
        <path d="M21.6 72.6 q1.6 1.4 3.2 0" stroke="#2a1a10" stroke-width="1.3" fill="none" stroke-linecap="round"/>
        <g transform="translate(0,44)">${hatPath(h.hat)}</g>
      </g></g>
      ${limb("M32 128 L8 104 L3 128", h.pants, 10)}${boot}
      <g transform="rotate(-20 30 126)"><g class="m-sob">
        ${limb("M30 90 L19 98 L18.5 80", h.sleeve, 8)}
        <circle cx="18.5" cy="79" r="3.8" fill="#e8b98f"/>
      </g></g>
      <circle class="m-tear" cx="5" cy="88" r="1.9" fill="#5fa8dc"/>
      <circle class="m-tear" cx="8" cy="90" r="1.6" fill="#5fa8dc"/>
      <circle class="m-tear" cx="3" cy="89" r="1.7" fill="#5fa8dc"/>
    </g>`;
  };

  function mournerGo(p) {
    if (bearState !== "off") { awaitingMourner.push(p); return; }
    const el = document.createElement("div");
    el.className = "hikers mourner searching";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = `<div class="hikers-inner"><svg viewBox="0 0 66 140" focusable="false">${mournerMarkup(crew[PARTNER])}</svg></div>`;
    el.style.transform = `translateX(${innerWidth}px)`;
    document.body.appendChild(el);
    const m = { el, p, anim: null, timer: null };
    p.mourner = m;
    mourners.push(m);

    const tx = Math.max(0, p.cx + p.w * 0.4); // sitting toes at the puddle's edge
    const walk = (x0, x1) => new Promise((done) => {
      m.anim = el.animate([{ transform: `translateX(${x0}px)` }, { transform: `translateX(${x1}px)` }],
        { duration: Math.max(300, (Math.abs(x1 - x0) / 55) * 1000), easing: "linear", fill: "forwards" });
      m.anim.onfinish = () => { el.style.transform = `translateX(${x1}px)`; stop(m.anim); m.anim = null; done(); };
    });
    const pause = (ms) => new Promise((done) => { m.timer = setTimeout(done, ms); });

    (async () => {
      const mid = tx + (innerWidth - tx) * 0.45;
      await walk(innerWidth, mid);
      el.classList.add("looking"); // stop and look around
      await pause(800);
      el.classList.add("look-back");
      await pause(1100);
      el.classList.remove("look-back");
      await pause(700);
      el.classList.remove("looking");
      scatterCrows(p);
      await walk(mid, tx);
      el.classList.replace("searching", "startled"); // finds the puddle
      await pause(1500);
      el.classList.remove("startled");
      el.classList.add("sitting");
      await pause(600);
      el.classList.add("weeping");
    })();
  }

  // If the bear comes back, the mourners get up and run.
  function mournersFlee() {
    mourners.splice(0).forEach((m) => {
      clearTimeout(m.timer);
      const x = xOf(m.el);
      stop(m.anim);
      m.el.style.transform = `translateX(${x}px)`;
      m.el.className = "hikers mourner running";
      m.p.mourner = null;
      const end = innerWidth + 20;
      m.el.animate([{ transform: `translateX(${x}px)` }, { transform: `translateX(${end}px)` }],
        { duration: Math.max(900, ((end - x) / 320) * 1000), easing: "ease-in", fill: "forwards" }
      ).onfinish = () => m.el.remove();
    });
  }

  addEventListener("keydown", (e) => {
    if (ignore(e)) return;
    const k = e.key.toLowerCase();
    if (k === "h") {
      if (hikerState === "off") hikersGo();
      else if (hikerState === "startled") straggleQueued = true;
      else if (hikerState === "running") straggle();
    } else if (k === "b") { bearGo(); hikersFlee(); }
  });
})();

// Squirrels slowly eat the page. The perched squirrels climb down one at a time and stay: each one nibbles
// a word letter by letter, then either pauses and carries on with the word before it,
// or scampers to another word nearby. Eaten letters stay gone until reload.
(function nibblers() {
  if (!document.getElementById("squirrel") || !document.body.animate) return;
  const TARGETS = ".hero-inner h1, .hero-inner p, .hero-inner dd, main h2, main h3, main p, main li, .site-foot p";
  const SKIP = "table, select, button, svg, script, .time, .when, .nibble, .toc";
  const WORD = /[A-Za-z’']{3,}/g;
  const rand = (a, b) => a + Math.random() * (b - a);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const whileHidden = async () => { while (document.hidden) await wait(1000); };

  function textNodes() {
    const seen = new Set(), out = [];
    document.querySelectorAll(TARGETS).forEach((el) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (seen.has(n) || n.parentElement.closest(SKIP) || !/[A-Za-z]{3}/.test(n.nodeValue)) continue;
        seen.add(n); out.push(n);
      }
    });
    return out;
  }
  const rangeFor = (node, m) => { const r = document.createRange(); r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length); return r; };

  // A random word that is fully on screen, clear of the nav bar and the bear's strip.
  function pickVisibleWord() {
    const nodes = textNodes();
    for (let tries = 0; tries < 80 && nodes.length; tries++) {
      const n = nodes[Math.floor(Math.random() * nodes.length)];
      const words = [...n.nodeValue.matchAll(WORD)];
      if (!words.length) continue;
      const range = rangeFor(n, words[Math.floor(Math.random() * words.length)]);
      const r = range.getBoundingClientRect();
      if (!r.width || r.top < 70 || r.bottom > innerHeight - 120 || r.left < 8 || r.right > innerWidth - 50) continue;
      return range;
    }
    return null;
  }

  // A word near a point on the page (document coordinates).
  function pickWordNear(x, y, maxD) {
    const vx = x - scrollX, vy = y - scrollY, found = [];
    for (const n of textNodes()) {
      const pr = n.parentElement.getBoundingClientRect();
      const ddx = Math.max(pr.left - vx, 0, vx - pr.right), ddy = Math.max(pr.top - vy, 0, vy - pr.bottom);
      if (Math.hypot(ddx, ddy) > maxD) continue;
      for (const m of n.nodeValue.matchAll(WORD)) {
        const range = rangeFor(n, m), r = range.getBoundingClientRect();
        if (!r.width) continue;
        const d = Math.hypot(r.right - vx, r.top + r.height / 2 - vy);
        if (d < maxD) found.push({ range, d });
      }
    }
    if (!found.length) return null;
    found.sort((p, q) => p.d - q.d);
    return found[Math.floor(Math.random() * Math.min(6, found.length))].range;
  }

  // The word just before one the squirrel has finished, in the same run of text.
  function wordBefore(span) {
    const prev = span.previousSibling;
    if (!prev || prev.nodeType !== 3 || prev.parentElement.closest(SKIP)) return null;
    const words = [...prev.nodeValue.matchAll(WORD)];
    return words.length ? rangeFor(prev, words[words.length - 1]) : null;
  }

  function wrap(range) {
    const span = document.createElement("span");
    span.className = "nibble";
    range.surroundContents(span);
    const word = span.textContent;
    span.textContent = "";
    const chars = [...word].map((ch) => {
      const c = document.createElement("span");
      c.className = "nib-char";
      c.textContent = ch;
      span.appendChild(c);
      return c;
    });
    return { span, chars };
  }

  function crumbs(ch) {
    const r = ch.getBoundingClientRect(), color = getComputedStyle(ch).color;
    for (let k = 0; k < 3; k++) {
      const c = document.createElement("span");
      c.className = "crumb";
      c.setAttribute("aria-hidden", "true");
      c.style.background = color;
      c.style.left = `${r.left + scrollX + rand(0, r.width)}px`;
      c.style.top = `${r.top + scrollY + r.height * rand(0.4, 0.8)}px`;
      document.body.appendChild(c);
      c.animate(
        [{ transform: "translate(0,0) rotate(0)", opacity: 1 },
         { transform: `translate(${rand(-9, 9)}px, ${rand(14, 28)}px) rotate(${rand(-90, 90)}deg)`, opacity: 0 }],
        { duration: rand(550, 900), easing: "cubic-bezier(.3,0,.8,.6)" }
      ).onfinish = () => c.remove();
    }
  }

  const sizeFor = (ch) => Math.max(26, Math.min(54, parseFloat(getComputedStyle(ch).fontSize) * 2.1));
  // Where the squirrel stands so its mouth is at the right edge of a letter.
  function spotFor(ch, size) {
    const r = ch.getBoundingClientRect();
    return { x: r.right + scrollX - size * 0.12, y: r.top + scrollY + r.height / 2 - size * 0.47 };
  }
  function setSpot(sq, p) { sq.el.style.left = `${p.x}px`; sq.el.style.top = `${p.y}px`; sq.x = p.x; sq.y = p.y; }

  async function idle(sq, ms) {
    sq.el.classList.add("idle");
    await wait(ms);
    sq.el.classList.remove("idle");
  }

  // Scamper to a letter in a series of small hops.
  async function hopTo(sq, ch) {
    const size = sizeFor(ch), to = spotFor(ch, size);
    const dx = to.x - sq.x, dy = to.y - sq.y, dist = Math.hypot(dx, dy);
    sq.el.classList.add("hopping");
    sq.el.classList.toggle("face-right", dx > 20);
    sq.el.style.width = `${size}px`;
    const hops = Math.max(1, Math.ceil(dist / 110));
    const start = { x: sq.x, y: sq.y };
    for (let k = 1; k <= hops; k++) {
      const p = { x: start.x + (dx * k) / hops, y: start.y + (dy * k) / hops };
      const sx = p.x - sq.x, sy = p.y - sq.y;
      setSpot(sq, p);
      await sq.el.animate(
        [{ transform: `translate(${-sx}px, ${-sy}px)` }, { transform: `translate(${-sx / 2}px, ${-sy / 2 - 14}px)` }, { transform: "translate(0,0)" }],
        { duration: 230, easing: "ease-in-out" }
      ).finished;
    }
    sq.el.classList.remove("hopping", "face-right");
  }

  async function eat(sq, chars) {
    const keep = chars.length > 3 && Math.random() < 0.35 ? 1 : 0; // sometimes leaves the first letter
    sq.el.classList.add("munching");
    for (let i = chars.length - 1; i >= keep; i--) {
      await whileHidden();
      setSpot(sq, spotFor(chars[i], sizeFor(chars[i])));
      await wait(140);
      if (Math.random() < 0.07) { // a breather mid-word
        sq.el.classList.remove("munching");
        await idle(sq, rand(1500, 3500));
        sq.el.classList.add("munching");
      }
      chars[i].classList.add("bitten");
      await wait(rand(180, 300));
      crumbs(chars[i]);
      chars[i].classList.add("eaten");
      await wait(rand(60, 160));
    }
    sq.el.classList.remove("munching");
  }

  // A perched squirrel climbs down from its edge and becomes a nibbler.
  async function leavePerch(sq, perch) {
    const r = perch.getBoundingClientRect();
    sq.el.style.width = `${r.width}px`;
    setSpot(sq, { x: r.left + scrollX, y: r.top + scrollY });
    if (perch.classList.contains("flip")) sq.el.classList.add("face-right");
    perch.classList.add("vacated");
    document.body.appendChild(sq.el);
    await sq.el.animate(
      [{ transform: "translate(0,0)" }, { transform: "translate(0,-10px)", offset: 0.5 }, { transform: "translate(0,0)" }],
      { duration: 300, easing: "ease-out" }
    ).finished;
    sq.el.classList.remove("face-right");
  }

  async function life(perch) {
    const el = document.createElement("div");
    el.className = "nibbler";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = `<svg viewBox="0 0 64 64" focusable="false"><use href="#squirrel" width="64" height="64"/></svg>`;
    const sq = { el, x: 0, y: 0 };
    let word;

    await leavePerch(sq, perch);
    let range = null;
    while (!range) {
      await whileHidden();
      range = pickWordNear(sq.x, sq.y, 500) || pickVisibleWord();
      if (!range) await idle(sq, 2000);
    }
    word = wrap(range);
    await hopTo(sq, word.chars[word.chars.length - 1]);

    for (;;) {
      await whileHidden();
      await eat(sq, word.chars);
      let next = null;
      if (Math.random() < 0.5) {
        await idle(sq, rand(1500, 4500));          // sit a while, then carry on where it left off
        next = wordBefore(word.span);
      }
      next = next || pickWordNear(sq.x, sq.y, 260) || pickVisibleWord();
      if (!next) { await idle(sq, 3000); continue; }
      word = wrap(next);                            // claim it so other squirrels leave it alone
      await hopTo(sq, word.chars[word.chars.length - 1]);
    }
  }

  // Perched squirrels that are on screen get first go; otherwise a newcomer hops in.
  function perchedOnScreen() {
    return [...document.querySelectorAll('.perch use[href="#squirrel"]')]
      .map((u) => u.closest("svg"))
      .filter((svg) => {
        if (svg.classList.contains("vacated")) return false;
        const r = svg.getBoundingClientRect();
        return r.width && r.top >= 0 && r.bottom < innerHeight - 20 && r.left > 0 && r.right < innerWidth;
      });
  }
  // Only the original perched squirrels eat: each one climbs down when it's in view.
  // No new squirrels are ever created, so nothing appears out of thin air.
  function recruit() {
    if (!document.querySelector('.perch:not(.vacated) use[href="#squirrel"]')) return; // all are busy eating
    const perched = document.hidden ? [] : perchedOnScreen();
    if (!perched.length) { setTimeout(recruit, 3000); return; } // wait until one is in view
    const perch = perched[Math.floor(Math.random() * perched.length)];
    life(perch).catch((err) => console.error("Squirrel stopped eating:", err));
    setTimeout(recruit, rand(10000, 18000));
  }
  setTimeout(recruit, 5000);
})();

// Mushrooms slowly take over the page. Colonies spread outward from the perched
// mushrooms, with the occasional spore starting a new colony. Spread speeds up as
// the population grows, capped so the page stays responsive. Resets on reload.
(function mushroomTakeover() {
  if (!document.getElementById("mushroom") || !document.body.animate) return;
  const MAX = 700;
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const colony = []; // ground points (document coordinates) mushrooms can spread from
  let count = 0;

  function seed() {
    document.querySelectorAll('.perch use[href="#mushroom"], .perch use[href="#shrooms"]').forEach((u) => {
      const r = u.closest("svg").getBoundingClientRect();
      if (r.width) colony.push({ x: r.left + scrollX + r.width / 2, y: r.bottom + scrollY });
    });
  }

  function sprout(x, y) {
    const big = Math.random() < 0.15;
    const h = big ? rand(34, 50) : rand(13, 30);
    const cluster = Math.random() < 0.4;
    const w = cluster ? h * 1.5 : h;
    const left = clamp(x - w / 2, 2, document.documentElement.clientWidth - w - 4);
    const top = clamp(y - h, 2, document.documentElement.scrollHeight - h - 4);
    const tilt = rand(-14, 14), flip = Math.random() < 0.5 ? -1 : 1;
    const el = document.createElement("div");
    el.className = "shroom";
    el.setAttribute("aria-hidden", "true");
    el.style.cssText = `left:${left}px;top:${top}px;width:${w}px;height:${h}px;transform:rotate(${tilt}deg) scale(${flip},1)`;
    el.innerHTML = cluster
      ? `<svg viewBox="0 0 72 48" focusable="false"><use href="#shrooms" width="72" height="48"/></svg>`
      : `<svg viewBox="0 0 48 48" focusable="false"><use href="#mushroom" width="48" height="48"/></svg>`;
    document.body.appendChild(el);
    el.animate(
      [{ transform: `rotate(${tilt}deg) scale(${flip * 0.05},0.05)` }, { transform: `rotate(${tilt}deg) scale(${flip * 0.9},1.08)`, offset: 0.8 }, { transform: `rotate(${tilt}deg) scale(${flip},1)` }],
      { duration: rand(2500, 6500), easing: "cubic-bezier(.2,.7,.3,1)" }
    );
    colony.push({ x: left + w / 2, y: top + h });
    count++;
  }

  function visibleParents() {
    const top = scrollY + 60, bottom = scrollY + innerHeight;
    return colony.filter((p) => p.y > top && p.y < bottom);
  }

  function tick() {
    if (!document.hidden && count < MAX) {
      const n = Math.min(MAX - count, 1 + Math.floor(count / 30));
      const onScreen = visibleParents();
      for (let i = 0; i < n; i++) {
        if (!colony.length || Math.random() < 0.08) {
          // A spore lands somewhere in view and starts a new colony.
          sprout(rand(20, innerWidth - 20), scrollY + rand(90, innerHeight - 40));
          continue;
        }
        const pool = onScreen.length && Math.random() < 0.6 ? onScreen : colony;
        const p = pool[Math.floor(Math.random() * pool.length)];
        const a = rand(0, Math.PI * 2), d = rand(14, 60);
        sprout(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d * 0.6);
      }
    }
    setTimeout(tick, rand(3500, 6000));
  }

  setTimeout(() => { seed(); tick(); }, 8000);
})();
