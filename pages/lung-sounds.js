/**
 * SmartCare Lung Sounds: page controller.
 * Owns audio playback, drawing and UI state. Samples come from lung-engine.js,
 * clinical content from lung-library.js.
 */
(() => {
  "use strict";

  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem(k);
        return v == null ? d : JSON.parse(v);
      } catch (e) {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch (e) {
        /* private mode */
      }
    },
  };
  const root = document.documentElement;
  root.dataset.theme =
    store.get("lung-theme", "dark") === "light" ? "light" : "dark";

  document.addEventListener("DOMContentLoaded", () => {
    const E = LungEngine;
    const L = LUNG_LIBRARY;
    const $ = (id) => document.getElementById(id);
    const el = (tag, props, ...kids) => {
      const n = Object.assign(document.createElement(tag), props || {});
      n.append(...kids.filter((k) => k != null));
      return n;
    };
    const SVG = "http://www.w3.org/2000/svg";
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const TONE = { normal: "Normal", caution: "Abnormal", critical: "Urgent" };
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    const setIcon = (btn, name) =>
      btn
        .querySelector("use")
        .setAttribute("href", "../icons/sprite.svg#" + name);

    const st = {
      mode: "sounds",
      sound: "vesicular",
      patient: "normal",
      site: "trachea",
      view: "front",
      piece: "wide",
      sev: 1,
      rate: 15,
      heart: false,
      marks: true,
      heard: new Set(),
      seed: 1,
    };
    const quiz = {
      kind: "sound",
      key: null,
      options: [],
      chosen: null,
      hint: false,
      played: false,
    };
    const scores = store.get("lung-quiz", null) || {};
    ["sound", "patient"].forEach((k) => {
      scores[k] = Object.assign(
        { right: 0, total: 0, streak: 0, miss: {} },
        scores[k],
      );
    });

    // What is being examined: one isolated sound, or a patient at a site.
    const inQuiz = () => st.mode === "quiz";
    const onPatient = () =>
      st.mode === "patients" || (inQuiz() && quiz.kind === "patient");
    const blind = () => inQuiz() && quiz.chosen == null;
    const subject = () =>
      onPatient() ? L.PATIENTS[st.patient] : L.SOUNDS[st.sound];
    const recipe = () =>
      onPatient() ? L.recipeAt(st.patient, st.site) : subject().recipe;

    // ── RENDERED BUFFERS ──────────────────────────────────────
    const cache = new Map();
    function rendered() {
      const heart = onPatient()
        ? st.heart
          ? L.HEART[st.site] || 0
          : 0
        : st.heart
          ? subject().heart || 0.1
          : 0;
      const opts = {
        rr: st.rate,
        ie: subject().ie,
        chestpiece: st.piece,
        severity: st.sev,
        heart,
        hr: 70 + st.rate,
        seed: st.seed,
      };
      const key = JSON.stringify([recipe(), opts]);
      let r = cache.get(key);
      if (!r) {
        r = E.render(recipe(), opts);
        r.hz = E.dominantHz(r.data);
        if (cache.size > 15) cache.delete(cache.keys().next().value);
        cache.set(key, r);
      }
      return r;
    }
    let sig = null; // the signal on screen and in the ears

    // Clips arrive after first paint; the current signal is then rebuilt.
    const clipState = new Map(Object.keys(L.CLIPS).map((k) => [k, "pending"]));
    let clipsLoading = true;
    function playbackBlock() {
      const required = inQuiz()
        ? [...clipState.keys()]
        : [
            ...(recipe().add || [])
              .filter((a) => a.type === "clip")
              .map((a) => a.name),
            ...(recipe().level !== 0 && clipState.has(recipe().breath)
              ? [recipe().breath]
              : []),
          ];
      if (required.length && clipsLoading)
        return "Loading required sound files…";
      if (required.some((k) => clipState.get(k) === "failed"))
        return "Required sound files could not load. Check your connection and reload the page.";
      if (required.some((k) => clipState.get(k) !== "ready"))
        return "Loading required sound files…";
      return "";
    }
    async function loadClips() {
      await Promise.all(
        Object.keys(L.CLIPS).map(async (k) => {
          try {
            const c = L.CLIPS[k];
            const res = await fetch("../sounds/lung/" + c.file);
            if (!res.ok) throw new Error(c.file + ": " + res.status);
            const data = E.parseWav(await res.arrayBuffer());
            if (
              data.length < Math.round((c.end - 0.1) * E.RATE) ||
              !data.some((v) => Math.abs(v) > 0.0001)
            )
              throw new Error(c.file + ": incomplete or silent recording");
            E.addClip(k, data, c);
            clipState.set(k, "ready");
          } catch {
            clipState.set(k, "failed");
          }
        }),
      );
      clipsLoading = false;
      cache.clear();
      refresh();
      renderDetails();
      if (inQuiz()) renderQuizOptions();
      root.dataset.clips = [...clipState.values()].includes("failed")
        ? "failed"
        : "ready";
    }

    // ── AUDIO ─────────────────────────────────────────────────
    const audio = { ctx: null, master: null, node: null, offset: 0, t0: 0 };
    const playing = () => !!audio.node;

    function position() {
      if (!playing()) return audio.offset;
      const heardAt =
        audio.ctx.currentTime - (audio.ctx.outputLatency || 0) - audio.t0;
      return (audio.offset + Math.max(0, heardAt)) % sig.loop;
    }
    const volume = () => Math.pow($("vol").value / 100, 2) * 1.6;

    function ensureAudio() {
      if (audio.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      // Keeps sound on when an iPhone is switched to silent.
      if (navigator.audioSession) navigator.audioSession.type = "playback";
      audio.ctx = new AC();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = volume();
      const limit = audio.ctx.createDynamicsCompressor();
      limit.threshold.value = -3;
      limit.ratio.value = 20;
      limit.attack.value = 0.002;
      audio.master.connect(limit).connect(audio.ctx.destination);
    }
    function release() {
      const n = audio.node;
      if (!n) return;
      const now = audio.ctx.currentTime;
      n.gain.gain.setValueAtTime(1, now);
      n.gain.gain.linearRampToValueAtTime(0, now + 0.04);
      n.src.stop(now + 0.05);
      audio.node = null;
    }
    function begin(offset) {
      const ctx = audio.ctx;
      const buf = ctx.createBuffer(1, sig.data.length, sig.rate);
      buf.copyToChannel(sig.data, 0);
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = buf;
      src.loop = true;
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.04);
      src.connect(gain).connect(audio.master);
      src.start(0, offset);
      audio.node = { src, gain };
      audio.offset = offset;
      audio.t0 = ctx.currentTime;
    }
    function play() {
      if (playbackBlock()) {
        syncTransport();
        return;
      }
      $("audioError").hidden = true;
      try {
        ensureAudio();
        release();
        begin(audio.offset);
        const node = audio.node;
        audio.ctx
          .resume()
          .then(() => {
            if (
              audio.node === node &&
              audio.ctx.state === "running" &&
              !playbackBlock()
            )
              noteHeard();
          })
          .catch(() => {
            if (audio.node === node) audioFailed();
          });
      } catch (e) {
        audioFailed();
        return;
      }
      syncTransport();
      requestAnimationFrame(frame);
    }
    function audioFailed() {
      pause();
      $("audioError").textContent =
        "Sound could not start. Check that this tab is allowed to play audio, then press Listen again.";
      $("audioError").hidden = false;
    }
    function pause() {
      if (playing()) {
        const p = position();
        release();
        audio.offset = p;
      }
      syncTransport();
      drawCursor();
    }
    function noteHeard() {
      if (onPatient()) st.heard.add(st.site);
      if (blind()) {
        quiz.played = true;
        renderQuizOptions();
      }
      renderSites();
    }

    // Swap in the current signal, keeping the same point in the breath.
    function refresh(restart) {
      const frac = sig && !restart ? position() / sig.loop : 0;
      const was = playing();
      release();
      sig = rendered();
      audio.offset = Math.min(frac * sig.loop, sig.loop - 0.001);
      if (was && !playbackBlock()) {
        begin(audio.offset);
        if (audio.ctx.state === "running") noteHeard();
      }
      syncTransport();
      page = -1;
      renderMonitor();
      drawCursor();
    }

    // ── DRAWING ───────────────────────────────────────────────
    let page = -1;
    const SPEC_MAX = 1600;

    // Sets the backing store to the displayed size and returns [ctx, w, h].
    function surface(c) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = c.clientWidth,
        h = c.clientHeight;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      const g = c.getContext("2d");
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      return [g, w, h];
    }

    // Dark navy through teal to pale yellow, brighter = louder.
    const STOPS = [
      [3, 10, 17],
      [12, 52, 84],
      [22, 132, 140],
      [140, 211, 140],
      [255, 243, 176],
    ];
    const RAMP = Array.from({ length: 256 }, (_, i) => {
      const x = (i / 255) * (STOPS.length - 1);
      const k = Math.min(STOPS.length - 2, Math.floor(x));
      return STOPS[k].map((v, c) => v + (STOPS[k + 1][c] - v) * (x - k));
    });

    const TYPE_NAME = {
      wheeze: "wheeze",
      rhonchus: "rhonchus",
      stridor: "stridor",
      squawk: "squawk",
      fine: "fine crackles",
      coarse: "coarse crackles",
      rub: "rub",
    };

    function drawPage(b) {
      const t0 = b * sig.T;
      drawWave(b, t0);
      drawSpectrogram(t0);
      $("breathNo").textContent = "Breath " + (b + 1) + " of " + sig.breaths;
    }

    function drawWave(b, t0) {
      const [g, w, h] = surface($("wave"));
      if (!w) return;
      const xi = (sig.ti / sig.T) * w;
      const xe = ((sig.ti + sig.te) / sig.T) * w;
      g.fillStyle = "rgba(79,209,197,.09)";
      g.fillRect(0, 0, xi, h);
      g.fillStyle = "rgba(143,180,255,.07)";
      g.fillRect(xi, 0, xe - xi, h);
      const mid = h * 0.54;
      const step = (sig.T * sig.rate) / w;
      const start = t0 * sig.rate;
      for (let x = 0; x < w; x++) {
        let lo = 0,
          hi = 0;
        const from = Math.floor(start + x * step),
          to = Math.min(sig.data.length, Math.ceil(start + (x + 1) * step));
        for (let j = from; j < to; j++) {
          if (sig.data[j] < lo) lo = sig.data[j];
          if (sig.data[j] > hi) hi = sig.data[j];
        }
        g.fillStyle = x < xi ? "#4fd1c5" : "#8fb4ff";
        const y = mid - hi * mid * 0.95;
        g.fillRect(x, y, 1, Math.max(1, (hi - lo) * mid * 0.95));
      }
      g.font = "600 11px Inter, system-ui, sans-serif";
      g.fillStyle = "#4fd1c5";
      g.fillText("In", 8, h - 7);
      g.fillStyle = "#8fb4ff";
      g.fillText("Out", xi + 8, h - 7);
      if (st.marks && !blind()) drawMarks(g, b, t0, w, h);
    }

    function drawMarks(g, b, t0, w, h) {
      const X = (t) => ((t - t0) / sig.T) * w;
      g.fillStyle = g.strokeStyle = "#ffc46b";
      const spans = {};
      sig.events.forEach((e) => {
        if (e.b !== b) return;
        if (e.d < 0.06) {
          g.fillRect(X(e.t), h - 24, 1.5, 7);
          return;
        }
        const phase = e.t - t0 < sig.ti ? "I" : "E";
        const s = (spans[e.type + phase] = spans[e.type + phase] || {
          type: e.type,
          a: Infinity,
          z: 0,
        });
        s.a = Math.min(s.a, e.t);
        s.z = Math.max(s.z, e.t + e.d);
      });
      Object.values(spans).forEach((s) =>
        g.fillRect(X(s.a), h - 21, X(s.z) - X(s.a), 3),
      );
      const names = [...new Set(sig.events.map((e) => TYPE_NAME[e.type]))].join(
        " + ",
      );
      if (names) {
        g.textAlign = "right";
        g.fillText(names[0].toUpperCase() + names.slice(1), w - 8, 16);
        g.textAlign = "left";
      }
    }

    const scratch = document.createElement("canvas");
    function drawSpectrogram(t0) {
      const [g, w, h] = surface($("spec"));
      if (!w) return;
      const cols = Math.min(420, Math.round(w / 1.5));
      const s = E.spectrogram(sig.data, t0, t0 + sig.T, cols, 512);
      const rows = Math.round(SPEC_MAX / s.hzPerBin);
      scratch.width = cols;
      scratch.height = rows;
      const sg = scratch.getContext("2d");
      const img = sg.createImageData(cols, rows);
      for (let c = 0; c < cols; c++)
        for (let r = 0; r < rows; r++) {
          const v = (s.db[c * s.bins + r] + 74) / 46;
          const rgb = RAMP[Math.max(0, Math.min(255, Math.round(v * 255)))];
          const o = ((rows - 1 - r) * cols + c) * 4;
          img.data[o] = rgb[0];
          img.data[o + 1] = rgb[1];
          img.data[o + 2] = rgb[2];
          img.data[o + 3] = 255;
        }
      sg.putImageData(img, 0, 0);
      g.imageSmoothingQuality = "high";
      g.drawImage(scratch, 0, 0, w, h);
      g.font = "500 10.5px Inter, system-ui, sans-serif";
      [400, 800, 1200].forEach((f) => {
        const y = h - (f / SPEC_MAX) * h;
        g.fillStyle = "rgba(255,255,255,.14)";
        g.fillRect(0, y, w, 1);
        g.fillStyle = "#c3d2df";
        g.fillText(f + " Hz", 8, y - 3);
      });
    }

    function drawCursor() {
      if (!sig) return;
      const t = position();
      const b = Math.min(sig.breaths - 1, Math.floor(t / sig.T));
      const u = t - b * sig.T;
      if (b !== page && !$("screen").hidden) {
        page = b;
        drawPage(b);
      }
      $("cursor").style.left = (100 * u) / sig.T + "%";
      const active = playing() || t > 0;
      const phase = !active
        ? ""
        : u < sig.ti
          ? "insp"
          : u < sig.ti + sig.te
            ? "exp"
            : "rest";
      const label = {
        "": "Ready",
        insp: "Breathing in",
        exp: "Breathing out",
        rest: "Pause",
      }[phase];
      if ($("phase").textContent !== label) {
        $("phase").textContent = label;
        $("phase").className = "phase " + phase;
      }
      let vol = 0;
      if (u < sig.ti) vol = 0.5 - 0.5 * Math.cos((Math.PI * u) / sig.ti);
      else if (u < sig.ti + sig.te)
        vol = 0.5 + 0.5 * Math.cos((Math.PI * (u - sig.ti)) / sig.te);
      if (!calm.matches)
        $("lungs").style.transform =
          `scale(${1 + 0.035 * vol}, ${1 + 0.06 * vol})`;
    }
    let looping = false;
    function frame() {
      if (looping) return;
      looping = true;
      const tick = () => {
        if (!playing()) {
          looping = false;
          return;
        }
        drawCursor();
        requestAnimationFrame(tick);
      };
      tick();
    }

    // Time-expanded waveform: how crackles are told apart on a recording.
    function drawExpanded(canvas, sound) {
      const r = E.render(sound.recipe, {
        rr: sound.rr,
        ie: sound.ie,
        breaths: 1,
      });
      if (!r.events.length) return; // clips still loading
      let best = null,
        top = 0;
      r.events.forEach((e) => {
        let p = 0;
        const a = Math.round(e.t * r.rate);
        for (let j = a; j < a + e.d * r.rate; j++)
          p = Math.max(p, Math.abs(r.data[j] || 0));
        if (p > top) {
          top = p;
          best = e;
        }
      });
      if (!best || !top) return;
      const span = best.type === "rub" ? 0.12 : 0.04;
      const mid = best.t + Math.min(best.d / 2, 0.4);
      const [g, w, h] = surface(canvas);
      g.strokeStyle = "#ffc46b";
      g.lineWidth = 1.6;
      g.beginPath();
      for (let x = 0; x <= w; x += 0.5) {
        const j = Math.round((mid - span / 2 + (x / w) * span) * r.rate);
        g.lineTo(x, h / 2 - ((r.data[j] || 0) / top) * h * 0.4);
      }
      g.stroke();
      g.fillStyle = "#8ba0b3";
      g.font = "500 11px Inter, system-ui, sans-serif";
      const bar = (0.01 / span) * w;
      g.fillRect(10, h - 10, bar, 2);
      g.fillText("10 ms", 10, h - 15);
    }

    // ── CHEST ─────────────────────────────────────────────────
    function buildChest() {
      for (const p of $("tissues").children) $("outline").append(p.cloneNode());
      for (const side of [-1, 1]) {
        const twig = (x, y, angle, len, width, depth) => {
          const X = x + side * len * Math.sin(angle),
            Y = y + len * Math.cos(angle);
          if (
            X < 48 ||
            X > 252 ||
            Y < 44 ||
            Y > 178 ||
            (side * (X - 150) < 34 && depth < 4)
          )
            return;
          const p = document.createElementNS(SVG, "path");
          p.setAttribute(
            "d",
            `M${x} ${y}Q${x + (X - x) * 0.34} ${y + (Y - y) * 0.65} ${X} ${Y}`,
          );
          p.setAttribute("stroke-width", width);
          $("branches").append(p);
          if (depth)
            [-0.56, 0.61].forEach((a) =>
              twig(X, Y, angle + a, len * 0.69, width * 0.64, depth - 1),
            );
        };
        [0.28, 1.12, 2.35].forEach((a) =>
          twig(150 + side * 29, 93, a, 30, 5, 5),
        );
      }
      Object.keys(L.SITES).forEach((id) => {
        const s = L.SITES[id];
        const b = el(
          "button",
          { type: "button", className: "site" },
          el("span"),
        );
        b.dataset.site = id;
        b.style.left = (s.x / 360) * 100 + "%";
        b.style.top = (s.y / 330) * 100 + "%";
        b.setAttribute("aria-label", s.name);
        b.title = s.name;
        b.onclick = () => {
          st.site = id;
          renderSites();
          refresh();
          if (!playing() && !playbackBlock()) play();
          syncUrl();
        };
        $("sites").append(b);
      });
    }

    // Ribs as mirrored arcs, plus the landmarks of each view.
    function drawBones() {
      const back = st.view === "back";
      let d = "";
      for (let i = 0; i < 8; i++) {
        const y = 92 + i * 23,
          reach = 92 + i * 7,
          drop = back ? 26 : 20;
        [-1, 1].forEach((s) => {
          d += back
            ? `M${180 + s * 12} ${y - 8}Q${180 + s * reach * 0.8} ${y - 6} ${180 + s * reach} ${y + drop}`
            : `M${180 + s * 14} ${y + 14}Q${180 + s * reach * 0.7} ${y + 24} ${180 + s * reach} ${y - 8}`;
        });
      }
      const marks = back
        ? "M180 40V300 M86 92L158 98L132 188Q98 150 86 92Z M274 92L202 98L228 188Q262 150 274 92Z"
        : "M172 74H188V206L180 220L172 206Z M168 72Q120 58 62 72 M192 72Q240 58 298 72";
      $("bones").replaceChildren();
      [
        [d, 6],
        [marks, back ? 5 : 7],
      ].forEach(([path, width]) => {
        const p = document.createElementNS(SVG, "path");
        p.setAttribute("d", path);
        p.setAttribute("stroke-width", width);
        $("bones").append(p);
      });
      const art = "translate(7.5 30.6) scale(1.15 1.12)";
      $("lungArt").setAttribute(
        "transform",
        back ? "translate(360 0) scale(-1 1) " + art : art,
      );
      $("airway").style.opacity = back ? 0.35 : 1;
      $("sideL").textContent = back ? "L" : "R";
      $("sideR").textContent = back ? "R" : "L";
    }

    function renderSites() {
      const probe = onPatient();
      const best = probe ? [] : subject().sites;
      for (const b of $("sites").children) {
        const id = b.dataset.site;
        b.hidden =
          L.SITES[id].view !== st.view || (!probe && !best.includes(id));
        b.disabled = !probe;
        b.classList.toggle("best", !probe);
        b.classList.toggle("heard", probe && st.heard.has(id));
        if (probe) b.setAttribute("aria-pressed", id === st.site);
        else b.removeAttribute("aria-pressed");
      }
      $("chestHint").textContent = probe
        ? `${st.heard.size} of ${Object.keys(L.SITES).length} sites heard`
        : "Best heard here";
      $("siteName").textContent = probe
        ? L.SITES[st.site].name
        : best.every((id) => L.SITES[id].view !== st.view)
          ? `Turn to the ${st.view === "front" ? "back" : "front"} to see the sites`
          : "";
      press("views", st.view);
    }
    function setView(v) {
      st.view = v;
      drawBones();
    }

    // ── MONITOR AND CONTROLS ──────────────────────────────────
    const press = (id, value) => {
      for (const b of $(id).children)
        b.setAttribute("aria-pressed", b.dataset.v === String(value));
    };
    const onSeg = (id, fn) => {
      for (const b of $(id).children) b.onclick = () => fn(b.dataset.v);
    };

    function renderMonitor() {
      const s = subject();
      const hide = blind();
      $("monName").textContent = hide
        ? onPatient()
          ? "Unknown patient"
          : "Unknown sound"
        : s.name;
      $("monPill").hidden = hide;
      $("monPill").textContent = s.pill || TONE[s.tone];
      $("monPill").className = "pill p-" + s.tone;
      const cover = hide && !quiz.hint;
      $("screen").hidden = cover;
      $("cover").hidden = !cover;
      $("nums").hidden = cover;
      $("markBtn").hidden = hide;
      $("nRate").textContent = Math.round(sig.rr) + "/min";
      $("nIE").textContent = "1:" + (sig.te / sig.ti).toFixed(1);
      $("nHz").textContent = sig.hz
        ? Math.round(sig.hz / 10) * 10 + " Hz"
        : "None";
      $("rate").value = st.rate;
      $("rateVal").textContent = Math.round(st.rate) + "/min";
      press("pieces", st.piece);
      press("sevs", st.sev);
      press("hearts", st.heart ? "on" : "off");
    }
    function syncTransport() {
      const block = playbackBlock();
      $("playBtn").disabled = Boolean(block);
      $("playLbl").textContent = playing() ? "Pause" : "Listen";
      setIcon($("playBtn"), playing() ? "pause" : "play");
      if (block) {
        $("audioError").textContent = block;
        $("audioError").dataset.clipBlocked = "true";
        $("audioError").hidden = false;
      } else if ($("audioError").dataset.clipBlocked) {
        delete $("audioError").dataset.clipBlocked;
        $("audioError").hidden = true;
      }
    }

    // ── LIBRARY AND NOTES ─────────────────────────────────────
    function renderLibrary() {
      const lib = $("lib");
      lib.hidden = inQuiz();
      $("lab").classList.toggle("no-lib", inQuiz());
      if (inQuiz()) return;
      const patients = onPatient();
      const items = patients ? L.PATIENTS : L.SOUNDS;
      const cur = patients ? st.patient : st.sound;
      lib.replaceChildren();
      let group = null;
      Object.keys(items).forEach((k) => {
        const it = items[k];
        const g = patients ? "Patients" : it.group;
        if (g !== group) {
          group = g;
          lib.append(el("p", { className: "lib-group", textContent: g }));
        }
        const b = el(
          "button",
          { type: "button", className: "lib-item" },
          el("i", { className: "t-" + it.tone }),
          it.name,
        );
        b.dataset.k = k;
        b.setAttribute("aria-pressed", k === cur);
        b.onclick = () => (patients ? openPatient(k) : openSound(k));
        lib.append(b);
      });
      revealCurrent();
    }
    function markLibrary() {
      const cur = onPatient() ? st.patient : st.sound;
      for (const b of $("lib").querySelectorAll(".lib-item"))
        b.setAttribute("aria-pressed", b.dataset.k === cur);
      revealCurrent();
    }
    // Scrolls the strip itself, never the page.
    function revealCurrent() {
      const lib = $("lib");
      const b = lib.querySelector('[aria-pressed="true"]');
      if (!b) return;
      const x = b.offsetLeft - lib.offsetLeft;
      if (lib.scrollWidth > lib.clientWidth)
        lib.scrollLeft = x - (lib.clientWidth - b.offsetWidth) / 2;
    }

    const list = (items) =>
      el("ul", {}, ...items.map((t) => el("li", { textContent: t })));
    const section = (title, ...body) =>
      el("section", {}, el("h3", { textContent: title }), ...body);
    const text = (t) => el("p", { textContent: t });

    function renderDetails() {
      const box = $("details");
      box.hidden = blind();
      if (blind()) return;
      const s = subject();
      const patient = onPatient();
      const act = el(
        "div",
        { className: "act " + s.tone },
        el("h3", {
          textContent: patient ? "What to do" : "What it means for you",
        }),
        text(s.act),
      );
      const items = patient ? L.PATIENTS : L.SOUNDS;
      const alike = el("div", { className: "alike" });
      s.alike.forEach((a) => {
        const key = patient ? a : a[0];
        const b = el(
          "button",
          { type: "button" },
          el("b", { textContent: items[key].name }),
          el("small", {
            textContent: patient ? items[key].findings[0] : a[1],
          }),
        );
        b.onclick = () => {
          if (inQuiz()) setMode(patient ? "patients" : "sounds", key);
          else if (patient) openPatient(key);
          else openSound(key);
          if (!playing()) play();
        };
        alike.append(b);
      });
      box.replaceChildren(
        el("h2", { textContent: s.name }),
        el("p", {
          className: "lead",
          textContent: patient ? s.stem : s.listen,
        }),
      );
      if (patient) {
        box.append(
          el(
            "div",
            { className: "cols" },
            section("What you should hear", list(s.findings)),
            section("Rest of the examination", text(s.exam)),
          ),
          act,
        );
      } else {
        const facts = el("dl", { className: "facts" });
        s.facts.forEach((f) =>
          facts.append(
            el("dt", { textContent: f[0] }),
            el("dd", { textContent: f[1] }),
          ),
        );
        box.append(
          el(
            "div",
            { className: "cols" },
            section("Recognise it", facts),
            section("Where it comes from", list(s.causes)),
            section("Why it sounds like this", text(s.why)),
          ),
          act,
        );
        if (s.recipe.add) {
          const c = el("canvas", { id: "expand" });
          c.setAttribute("role", "img");
          c.setAttribute("aria-label", "Time-expanded waveform of " + s.name);
          box.append(
            el("h3", {
              className: "sub-h",
              textContent: "Waveform, slowed down",
            }),
            c,
          );
          drawExpanded(c, s);
        }
      }
      box.append(
        el("h3", {
          className: "sub-h",
          textContent: patient
            ? "Compare with another patient"
            : "Compare with a similar sound",
        }),
        alike,
      );
    }

    // ── NAVIGATION ────────────────────────────────────────────
    function syncUrl() {
      const q = inQuiz()
        ? "?quiz=" + quiz.kind
        : onPatient()
          ? `?patient=${st.patient}&site=${st.site}`
          : "?sound=" + st.sound;
      history.replaceState(null, "", location.pathname + q);
    }
    function showSubject() {
      // A fixed rate per sound would give the quiz answer away.
      st.rate =
        inQuiz() && !onPatient()
          ? 14 + Math.floor(Math.random() * 9)
          : subject().rr;
      $("stage").classList.toggle("sound-first", !onPatient());
      renderSites();
      refresh(true);
      renderDetails();
      syncUrl();
    }
    function openSound(k) {
      st.sound = k;
      if (!L.SOUNDS[k].sites.some((id) => L.SITES[id].view === st.view))
        setView(st.view === "front" ? "back" : "front");
      markLibrary();
      showSubject();
      announce(L.SOUNDS[k].name);
    }
    function openPatient(k, site) {
      st.patient = k;
      st.heard.clear();
      st.site = site || "trachea";
      setView(L.SITES[st.site].view);
      markLibrary();
      showSubject();
      announce(L.PATIENTS[k].name);
    }
    const announce = (t) => ($("announce").textContent = t);

    function setMode(mode, key, site) {
      pause();
      st.mode = mode;
      st.seed = 1;
      st.sev = 1;
      press("modes", mode);
      $("quiz").hidden = mode !== "quiz";
      document
        .querySelectorAll(".learn-only")
        .forEach((n) => (n.hidden = mode === "quiz"));
      $("chest").hidden = false;
      $("stage").style.gridTemplateColumns = "";
      renderLibrary();
      if (mode === "sounds") openSound(key || st.sound);
      else if (mode === "patients") openPatient(key || st.patient, site);
      else ask();
    }

    // ── QUIZ ──────────────────────────────────────────────────
    const shuffle = (a) => {
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };

    function ask() {
      const patient = quiz.kind === "patient";
      const bank = patient ? L.PATIENTS : L.SOUNDS;
      const pool = patient ? Object.keys(bank) : L.QUIZ_SOUNDS;
      const miss = scores[quiz.kind].miss;
      // Items missed before come up more often; never the same one twice.
      const bag = [];
      pool.forEach((k) => {
        if (k !== quiz.key)
          for (let i = 0; i <= Math.min(3, miss[k] || 0); i++) bag.push(k);
      });
      const key = pick(bag);
      const near = bank[key].alike
        .map((a) => (patient ? a : a[0]))
        .filter((k) => pool.includes(k));
      const rest = shuffle(pool.filter((k) => k !== key && !near.includes(k)));
      Object.assign(quiz, {
        key,
        options: shuffle([key, ...near.concat(rest).slice(0, 3)]),
        chosen: null,
        hint: false,
        played: false,
      });
      if (patient) st.patient = key;
      else st.sound = key;
      st.seed = 1 + Math.floor(Math.random() * 1e6);
      st.sev = 1;
      st.site = "trachea";
      st.heard.clear();
      setView("front");
      $("chest").hidden = !patient;
      $("stage").style.gridTemplateColumns = patient ? "" : "minmax(0, 1fr)";
      press("qKinds", quiz.kind);
      showSubject();
      renderQuiz();
    }
    function renderQuiz() {
      const patient = quiz.kind === "patient";
      const s = scores[quiz.kind];
      $("qTitle").textContent = patient
        ? "What is wrong with this patient?"
        : "What do you hear?";
      $("qPrompt").textContent = patient
        ? subject().stem +
          " Place the stethoscope on the chest, front and back."
        : "Press Listen, then choose.";
      $("qScore").textContent = s.total
        ? `${s.right} of ${s.total} correct, streak ${s.streak}`
        : "No answers yet";
      $("qResult").replaceChildren();
      $("qActions").hidden = true;
      renderQuizOptions();
    }
    function renderQuizOptions() {
      const patient = quiz.kind === "patient";
      const bank = patient ? L.PATIENTS : L.SOUNDS;
      const ready =
        !playbackBlock() && (patient ? st.heard.size >= 2 : quiz.played);
      const done = quiz.chosen != null;
      $("qOpts").replaceChildren(
        ...quiz.options.map((k) => {
          const b = el("button", {
            type: "button",
            textContent: bank[k].name,
            disabled: done || !ready,
          });
          if (done && k === quiz.key) {
            b.className = "right";
            b.append(el("em", { textContent: "Correct answer" }));
          } else if (done && k === quiz.chosen) {
            b.className = "wrong";
            b.append(el("em", { textContent: "Your answer" }));
          }
          b.onclick = () => answer(k);
          return b;
        }),
      );
      if (!done)
        $("qResult").textContent =
          playbackBlock() ||
          (ready
            ? ""
            : patient
              ? "Listen to at least two sites to unlock the answers."
              : "Answers unlock once you have listened.");
    }
    function answer(k) {
      const patient = quiz.kind === "patient";
      if (
        playbackBlock() ||
        quiz.chosen != null ||
        !(patient ? st.heard.size >= 2 : quiz.played)
      )
        return;
      const s = scores[quiz.kind];
      const right = k === quiz.key;
      quiz.chosen = k;
      s.total++;
      s.right += right ? 1 : 0;
      s.streak = right ? s.streak + 1 : 0;
      s.miss[quiz.key] = Math.max(
        0,
        (s.miss[quiz.key] || 0) + (right ? -1 : 2),
      );
      store.set("lung-quiz", scores);
      renderQuiz();
      const it = subject();
      const clash = patient
        ? null
        : (it.alike.find((a) => a[0] === k) || [])[1];
      $("qResult").replaceChildren(
        el("h3", {
          textContent: right ? "Correct: " + it.name : "This was: " + it.name,
        }),
        text(patient ? it.findings.join(". ") + "." : it.listen),
        clash ? text(clash) : "",
      );
      $("qActions").hidden = false;
      page = -1;
      renderMonitor();
      renderSites();
      renderDetails();
      drawCursor();
      $("qNext").focus({ preventScroll: true });
    }

    // ── WIRING ────────────────────────────────────────────────
    onSeg("modes", (v) => v !== st.mode && setMode(v));
    onSeg("qKinds", (v) => {
      if (v === quiz.kind) return;
      pause();
      quiz.kind = v;
      quiz.key = null;
      ask();
    });
    onSeg("views", (v) => {
      setView(v);
      renderSites();
    });
    onSeg("pieces", (v) => {
      st.piece = v;
      refresh();
    });
    onSeg("sevs", (v) => {
      st.sev = Number(v);
      refresh();
    });
    onSeg("hearts", (v) => {
      st.heart = v === "on";
      refresh();
    });
    let rateTimer;
    $("rate").oninput = () => {
      st.rate = Number($("rate").value);
      $("rateVal").textContent = st.rate + "/min";
      clearTimeout(rateTimer);
      rateTimer = setTimeout(refresh, 120);
    };
    $("vol").value = store.get("lung-volume", 60);
    $("vol").oninput = () => {
      store.set("lung-volume", Number($("vol").value));
      if (audio.ctx)
        audio.master.gain.setTargetAtTime(
          volume(),
          audio.ctx.currentTime,
          0.02,
        );
    };
    $("playBtn").onclick = () => (playing() ? pause() : play());
    $("markBtn").onclick = () => {
      st.marks = !st.marks;
      $("markBtn").setAttribute("aria-pressed", st.marks);
      page = -1;
      drawCursor();
    };
    $("hintBtn").onclick = () => {
      quiz.hint = true;
      renderMonitor();
      page = -1;
      drawCursor();
      $("playBtn").focus({ preventScroll: true });
    };
    $("qNext").onclick = () => {
      pause();
      ask();
      if (quiz.kind === "sound") play();
      $("quiz").scrollIntoView({ block: "nearest" });
    };
    $("qStudy").onclick = () =>
      setMode(quiz.kind === "patient" ? "patients" : "sounds", quiz.key);

    function syncTheme() {
      const light = root.dataset.theme === "light";
      setIcon($("themeBtn"), light ? "sun" : "moon");
      $("themeBtn").setAttribute(
        "aria-label",
        `Switch to ${light ? "dark" : "light"} theme`,
      );
    }
    $("themeBtn").onclick = () => {
      root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
      store.set("lung-theme", root.dataset.theme);
      syncTheme();
    };
    document.addEventListener("keydown", (e) => {
      if (e.key !== " " || e.target.closest("button, input, a")) return;
      e.preventDefault();
      $("playBtn").click();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) pause();
    });
    window.addEventListener("pagehide", pause);
    let sizeTimer;
    window.addEventListener("resize", () => {
      clearTimeout(sizeTimer);
      sizeTimer = setTimeout(() => {
        page = -1;
        drawCursor();
        if ($("expand") && !onPatient()) drawExpanded($("expand"), subject());
      }, 120);
    });

    // ── START ─────────────────────────────────────────────────
    buildChest();
    drawBones();
    syncTheme();
    const q = new URLSearchParams(location.search);
    const has = (o, k) => k && Object.prototype.hasOwnProperty.call(o, k);
    if (has(L.PATIENTS, q.get("patient")))
      setMode(
        "patients",
        q.get("patient"),
        has(L.SITES, q.get("site")) ? q.get("site") : null,
      );
    else if (q.has("quiz")) {
      quiz.kind = q.get("quiz") === "patient" ? "patient" : "sound";
      setMode("quiz");
    } else
      setMode(
        "sounds",
        has(L.SOUNDS, q.get("sound")) ? q.get("sound") : "vesicular",
      );
    loadClips();
  });
})();
