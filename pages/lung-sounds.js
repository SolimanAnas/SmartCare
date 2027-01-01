/**
 * SmartCare Lung Sounds: page controller.
 * Owns audio playback, drawing and UI state. Samples come from lung-engine.js,
 * clinical content from lung-library.js, the illustration from lung-anatomy.js.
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
    store.get("lung-theme", "light") === "light" ? "light" : "dark";

  document.addEventListener("DOMContentLoaded", () => {
    const E = LungEngine;
    const L = LUNG_LIBRARY;
    const $ = (id) => document.getElementById(id);
    const el = (tag, props, ...kids) => {
      const n = Object.assign(document.createElement(tag), props || {});
      n.append(...kids.filter((k) => k != null));
      return n;
    };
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
      where: false, // the listening sites, in place of the source
      muted: false,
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
    // Patients are always examined on the chest; a sound shows its source.
    const onChest = () => onPatient() || st.where;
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
        r.peak = r.data.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
        if (cache.size > 15) cache.delete(cache.keys().next().value);
        cache.set(key, r);
      }
      return r;
    }
    const body = LungAnatomy.create($("body"), $("torsoImage"));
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
    const volume = () =>
      st.muted ? 0 : Math.pow($("vol").value / 100, 2) * 1.6;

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
      // A muted transport must not satisfy the quiz listening requirement.
      if (volume() <= 0 || !playing() || audio.ctx.state !== "running") return;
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

    const ink = (name) =>
      getComputedStyle(root)
        .getPropertyValue("--" + name)
        .trim();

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

    // One breath of the samples being played: their lowest and highest value
    // in each column. Quiet sounds stay small; only loud ones fill the height.
    function drawWave(b, t0) {
      const [g, w, h] = surface($("wave"));
      if (!w) return;
      const xi = (sig.ti / sig.T) * w;
      const xe = ((sig.ti + sig.te) / sig.T) * w;
      g.fillStyle = ink("grid");
      for (let x = 0; x < w; x += 22) g.fillRect(x, 26, 1, h - 60);
      for (let y = 26; y <= h - 34; y += (h - 60) / 6)
        g.fillRect(0, Math.round(y), w, 1);
      const insp = ink("insp"),
        exp = ink("exp");
      const mid = 26 + (h - 60) / 2;
      const reach = (h - 60) / 2 / Math.max(0.18, sig.peak);
      const step = (sig.T * sig.rate) / w;
      const start = t0 * sig.rate;
      for (let x = 0; x < w; x += 0.5) {
        let lo = 0,
          hi = 0;
        const from = Math.floor(start + x * step),
          to = Math.min(sig.data.length, Math.ceil(start + (x + 0.5) * step));
        for (let j = from; j < to; j++) {
          if (sig.data[j] < lo) lo = sig.data[j];
          if (sig.data[j] > hi) hi = sig.data[j];
        }
        g.fillStyle = x < xi ? insp : exp;
        g.fillRect(
          x,
          mid - hi * reach - 0.6,
          0.5,
          Math.max(1.2, (hi - lo) * reach + 1.2),
        );
      }
      // Phase brackets, from the same timings the audio was built with.
      g.font = "550 12px Inter, system-ui, sans-serif";
      g.textAlign = "center";
      [
        [0, xi, insp, "Inspiration", "In"],
        [xi, xe, exp, "Expiration", "Out"],
      ].forEach(([a, z, colour, long, short]) => {
        const y = h - 15;
        const room = z - a - 16;
        const name = g.measureText(long).width + 22 < room ? long : short;
        const half = g.measureText(name).width / 2 + 7;
        const c = (a + z) / 2;
        g.fillStyle = colour;
        g.fillText(name, c, y + 4);
        g.globalAlpha = 0.6;
        g.fillRect(a + 8, y, c - half - a - 8, 1);
        g.fillRect(c + half, y, z - 8 - c - half, 1);
        g.fillRect(a + 8, y - 4, 1.5, 9);
        g.fillRect(z - 9.5, y - 4, 1.5, 9);
        g.globalAlpha = 1;
      });
      g.textAlign = "left";
      if (st.marks && !blind()) drawMarks(g, b, t0, w, h);
    }

    function drawMarks(g, b, t0, w, h) {
      const X = (t) => ((t - t0) / sig.T) * w;
      g.fillStyle = ink("added");
      const spans = {};
      sig.events.forEach((e) => {
        if (e.b !== b) return;
        if (e.d < 0.06) {
          g.fillRect(X(e.t), h - 35, 1.5, 6);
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
        g.fillRect(X(s.a), h - 32, X(s.z) - X(s.a), 2.5),
      );
      const names = [...new Set(sig.events.map((e) => TYPE_NAME[e.type]))].join(
        " + ",
      );
      if (names) {
        g.font = "600 11.5px Inter, system-ui, sans-serif";
        g.textAlign = "center";
        // Keep the annotation clear of the phase label and breath count.
        if (w >= 320)
          g.fillText(
            names[0].toUpperCase() + names.slice(1),
            w / 2,
            17,
            w - 230,
          );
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
      const frac = u / sig.T;
      $("cursor").hidden = !playing() && !t;
      $("cursor").style.left = $("cursor2").style.left = 100 * frac + "%";
      $("time").textContent = `${u.toFixed(1)} / ${sig.T.toFixed(1)} s`;
      if (!seeking) $("seek").value = Math.round(1000 * frac);
      $("seek").style.setProperty("--done", 100 * frac + "%");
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
      const positionLabel = `${u.toFixed(1)} of ${sig.T.toFixed(1)} seconds, ${label.toLowerCase()}`;
      if ($("seek").getAttribute("aria-valuetext") !== positionLabel)
        $("seek").setAttribute("aria-valuetext", positionLabel);
      let vol = 0;
      if (u < sig.ti) vol = 0.5 - 0.5 * Math.cos((Math.PI * u) / sig.ti);
      else if (u < sig.ti + sig.te)
        vol = 0.5 + 0.5 * Math.cos((Math.PI * (u - sig.ti)) / sig.te);
      body.update(sig, b, u, vol, calm.matches, playing());
    }
    // Drag the playhead within the breath on screen.
    let seeking = false;
    function seek(frac) {
      const b = Math.max(0, page);
      const was = playing();
      release();
      audio.offset = Math.min((b + frac) * sig.T, (b + 1) * sig.T - 0.01);
      if (was) begin(audio.offset);
      drawCursor();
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
      g.strokeStyle = ink("added");
      g.lineWidth = 1.6;
      g.beginPath();
      for (let x = 0; x <= w; x += 0.5) {
        const j = Math.round((mid - span / 2 + (x / w) * span) * r.rate);
        g.lineTo(x, h / 2 - ((r.data[j] || 0) / top) * h * 0.4);
      }
      g.stroke();
      g.fillStyle = "#d5e4ee";
      g.font = "500 11px Inter, system-ui, sans-serif";
      const bar = (0.01 / span) * w;
      g.fillRect(10, h - 10, bar, 2);
      g.fillText("10 ms", 10, h - 15);
    }

    // ── CHEST ─────────────────────────────────────────────────
    function buildChest() {
      Object.keys(L.SITES).forEach((id) => {
        const s = L.SITES[id];
        const b = el(
          "button",
          { type: "button", className: "site" },
          el("span"),
        );
        b.dataset.site = id;
        b.style.left = (s.x / 360) * 100 + "%";
        b.style.top = ((s.y + 24) / 354) * 100 + "%";
        b.setAttribute("aria-label", s.name);
        b.title = s.name;
        b.onclick = () => {
          st.site = id;
          renderSites();
          refresh();
          if (!playing() && !playbackBlock()) play();
          renderHearing();
          syncUrl();
        };
        $("sites").append(b);
      });
    }

    function renderSites() {
      const probe = onPatient();
      const best = probe || blind() ? [] : subject().sites;
      const chest = onChest();
      $("sites").hidden = !chest;
      $("views").hidden = !chest;
      $("whereBtn").hidden = probe;
      $("whereBtn").setAttribute("aria-pressed", st.where);
      $("whereLbl").textContent = st.where
        ? "Show the source"
        : "Where to listen";
      for (const b of $("sites").children) {
        const id = b.dataset.site;
        b.hidden =
          L.SITES[id].view !== st.view || (!probe && !best.includes(id));
        b.disabled = !probe;
        b.classList.toggle("best", best.includes(id));
        b.classList.toggle("heard", probe && st.heard.has(id));
        if (probe) b.setAttribute("aria-pressed", id === st.site);
        else b.removeAttribute("aria-pressed");
      }
      $("chestHint").textContent = probe
        ? `${st.heard.size} of ${Object.keys(L.SITES).length} sites heard`
        : chest
          ? "Best heard here"
          : "";
      $("siteName").textContent = probe
        ? L.SITES[st.site].name
        : chest && best.every((id) => L.SITES[id].view !== st.view)
          ? `Turn to the ${st.view === "front" ? "back" : "front"} to see the sites`
          : "";
      press("views", st.view);
    }
    function setView(v) {
      st.view = v;
      drawBody();
    }
    // Before a quiz answer the drawing gives nothing away.
    function drawBody() {
      body.setView(onChest(), onChest() && st.view === "back");
      body.setScene(onChest() || blind() ? null : st.sound, L.SOUNDS[st.sound]);
      if (sig) drawCursor();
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
      document.querySelector(".steps").hidden = inQuiz();
      $("brief").textContent = hide ? "" : onPatient() ? s.stem : s.brief;
      $("wave").setAttribute(
        "aria-label",
        `Waveform of one breath: ${sig.ti.toFixed(1)} seconds in, ${sig.te.toFixed(1)} seconds out`,
      );
      const cover = hide && !quiz.hint;
      $("screen").hidden = cover;
      $("cover").hidden = !cover;
      $("techBtn").hidden = cover;
      $("tech").hidden =
        cover || $("techBtn").getAttribute("aria-expanded") !== "true";
      $("nRate").textContent = Math.round(sig.rr) + "/min";
      $("nIE").textContent = "1:" + (sig.te / sig.ti).toFixed(1);
      $("nHz").textContent = sig.hz
        ? Math.round(sig.hz / 10) * 10 + " Hz"
        : "None";
      $("rate").value = st.rate;
      $("rateVal").textContent = Math.round(st.rate) + "/min";
      $("rateLabel").textContent = Math.round(st.rate) + "/min";
      $("rateBtn").setAttribute(
        "aria-label",
        `Breathing rate ${Math.round(st.rate)} per minute, change`,
      );
      press("pieces", st.piece);
      press("sevs", st.sev);
      press("hearts", st.heart ? "on" : "off");
    }
    function syncTransport() {
      const block = playbackBlock();
      $("playBtn").disabled = Boolean(block);
      $("playLbl").textContent = playing() ? "Pause" : "Listen";
      $("playBtn").title = $("playLbl").textContent;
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
    const library = () => (onPatient() ? L.PATIENTS : L.SOUNDS);
    function open(k) {
      if (onPatient()) openPatient(k);
      else openSound(k);
      reveal($("screen"));
      // The library stays in reach even when the monitor is above the viewport.
      if ($("stage").getBoundingClientRect().top < 0)
        $("stage").scrollIntoView({ block: "start" });
    }
    function renderPicker() {
      $("picker").hidden = inQuiz();
      $("lab").classList.toggle("quizzing", inQuiz());
      if (inQuiz()) return;
      $("libraryTitle").textContent = onPatient()
        ? "Patient cases"
        : "Sound library";
      $("search").placeholder = onPatient()
        ? "Search patients"
        : "Search sounds";
      $("search").setAttribute("aria-label", $("search").placeholder);
      $("search").value = "";
      renderChoices();
    }

    // A single list serves the desktop sidebar and the compact dialog.
    const sheet = $("libraryDialog");
    const compact = matchMedia("(max-width: 1049px)");
    const currentKey = () => (onPatient() ? st.patient : st.sound);
    function matchingKeys() {
      const items = library();
      const query = $("search").value.toLowerCase().trim();
      return Object.keys(items).filter((key) => {
        const item = items[key];
        return (
          item.name.toLowerCase().includes(query) ||
          item.group?.toLowerCase().startsWith(query)
        );
      });
    }
    function renderChoices() {
      const choices = $("choices");
      choices.replaceChildren();
      const keys = matchingKeys();
      $("count").textContent = keys.length;
      $("empty").hidden = keys.length !== 0;
      let group;
      for (const key of keys) {
        const item = library()[key];
        if (!group || group.dataset.group !== item.group) {
          group = el("div");
          if (item.group) {
            group.dataset.group = item.group;
            group.append(el("h3", {}, item.group));
          }
          choices.append(group);
        }
        const button = el("button", { type: "button" }, item.name);
        button.dataset.key = key;
        button.onclick = () => choose(key);
        group.append(button);
      }
      syncChoices(false);
    }
    function syncChoices(reveal) {
      const choices = $("choices");
      for (const button of choices.querySelectorAll("button")) {
        const active = button.dataset.key === currentKey();
        button.setAttribute("aria-current", active);
        if (active && reveal) {
          const y = button.offsetTop - choices.scrollTop;
          if (y < 0 || y + button.offsetHeight > choices.clientHeight)
            choices.scrollTop = button.offsetTop - choices.clientHeight / 2;
        }
      }
    }
    function step(by) {
      let keys =
        sheet.open || !compact.matches
          ? matchingKeys()
          : Object.keys(library());
      if (!keys.includes(currentKey()) || keys.length < 2) {
        $("search").value = "";
        renderChoices();
        keys = matchingKeys();
      }
      const i = keys.indexOf(currentKey());
      open(keys[(i + by + keys.length) % keys.length]);
    }

    // What the stethoscope picks up right now, in one glance.
    function renderHearing() {
      $("hearing").hidden = blind();
      if (blind()) return;
      let s = subject().source;
      if (onPatient()) {
        const r = recipe();
        const added = (r.add || []).map((a) => {
          const name = a.type === "clip" ? L.SOUNDS[a.name].name : "Crackles";
          return a.amp < 0.2 ? "Faint " + name.toLowerCase() : name;
        });
        const level = r.level == null ? 1 : r.level;
        const breath = !r.breath
          ? ""
          : level < 0.06
            ? "Almost no breath sound"
            : level <= 0.4
              ? "Diminished breath sound"
              : L.SOUNDS[r.breath].name + " breathing";
        s = {
          title: added.length
            ? added
                .join(" and ")
                .replace(/ and (.)/, (m, c) => " and " + c.toLowerCase())
            : breath,
          text:
            added.length && breath ? "Over: " + breath.toLowerCase() + "." : "",
          when: "At: " + L.SITES[st.site].name,
        };
      }
      $("facts").replaceChildren();
      if (!onPatient()) {
        for (const [label, value] of subject().facts)
          $("facts").append(el("dt", {}, label), el("dd", {}, value));
      }
      $("hearTitle").textContent = s.title;
      $("hearText").textContent = s.text;
      $("hearWhen").textContent = s.when;
    }

    const list = (items) =>
      el("ul", {}, ...items.map((t) => el("li", { textContent: t })));
    const section = (title, ...body) =>
      el("section", {}, el("h3", { textContent: title }), ...body);
    const text = (t) => el("p", { textContent: t });

    function renderDetails() {
      renderHearing();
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
          if (inQuiz()) {
            setMode(patient ? "patients" : "sounds", key);
            $("stage").scrollIntoView({ block: "start" });
          } else open(key);
          if (!playing()) play();
        };
        alike.append(b);
      });
      box.replaceChildren();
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
        box.append(
          el(
            "div",
            { className: "cols" },
            section("How the sound is made", text(s.why)),
            section("Tell it apart", text(s.listen)),
            section("Seen with", list(s.causes)),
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
      if (!inQuiz()) {
        $("pick").setAttribute(
          "aria-label",
          `Choose ${onPatient() ? "patient" : "sound"}, current selection ${subject().name}`,
        );
        if (!compact.matches && !matchingKeys().includes(currentKey())) {
          $("search").value = "";
          renderChoices();
        }
        syncChoices(true);
      }
      drawBody();
      renderSites();
      refresh(true);
      renderDetails();
      syncUrl();
    }
    function openSound(k) {
      st.sound = k;
      if (!L.SOUNDS[k].sites.some((id) => L.SITES[id].view === st.view))
        setView(st.view === "front" ? "back" : "front");
      showSubject();
      announce(L.SOUNDS[k].name);
    }
    function openPatient(k, site) {
      st.patient = k;
      st.heard.clear();
      st.site = site || "trachea";
      setView(L.SITES[st.site].view);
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
      $("stage").classList.remove("solo");
      renderPicker();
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
      st.where = false;
      st.heard.clear();
      setView("front");
      $("chest").hidden = !patient;
      $("stage").classList.toggle("solo", !patient);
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
        : "Press play, then choose a sound.";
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
      // Now the picture may explain the answer.
      $("chest").hidden = false;
      $("stage").classList.remove("solo");
      st.where = false;
      renderMonitor();
      renderSites();
      renderDetails();
      drawBody();
      $("qNext").focus({ preventScroll: true });
    }

    // ── WIRING ────────────────────────────────────────────────
    onSeg("modes", (v) => {
      if (v === st.mode) return;
      setMode(v);
      reveal(inQuiz() ? $("quiz") : $("stage"));
    });
    // Cancel any in-flight reveal before showing a different subject.
    function reveal(node) {
      node.getAnimations().forEach((animation) => animation.cancel());
      if (calm.matches) return;
      node.animate(
        [
          { opacity: 0.6, transform: "translateY(5px)" },
          { opacity: 1, transform: "none" },
        ],
        {
          duration: 160,
          easing: getComputedStyle(root).getPropertyValue("--ease").trim(),
        },
      );
    }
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
      $("rateVal").textContent = $("rateLabel").textContent = st.rate + "/min";
      clearTimeout(rateTimer);
      rateTimer = setTimeout(refresh, 120);
    };
    function setGain() {
      setIcon($("muteBtn"), st.muted ? "volume-x" : "volume-2");
      $("muteBtn").setAttribute("aria-pressed", st.muted);
      if (audio.ctx)
        audio.master.gain.setTargetAtTime(
          volume(),
          audio.ctx.currentTime,
          0.02,
        );
      if (playing() && !playbackBlock() && volume() > 0) noteHeard();
    }
    $("vol").value = store.get("lung-volume", 60);
    $("vol").oninput = () => {
      store.set("lung-volume", Number($("vol").value));
      st.muted = false;
      setGain();
    };
    $("muteBtn").onclick = () => {
      st.muted = !st.muted;
      setGain();
    };
    $("seek").oninput = () => {
      seeking = true;
      seek($("seek").value / 1000);
    };
    $("seek").onchange = () => (seeking = false);
    $("search").oninput = renderChoices;
    $("search").onkeydown = (event) => {
      if (event.key !== "Enter" || event.isComposing) return;
      const first = matchingKeys()[0];
      if (!first) return;
      event.preventDefault();
      choose(first);
      if (!compact.matches) $("playBtn").focus();
    };

    function choose(key) {
      if (sheet.open) sheet.close();
      open(key);
    }
    function placeLibrary() {
      if (compact.matches) sheet.append($("picker"));
      else {
        if (sheet.open) sheet.close();
        sheet.after($("picker"));
      }
      if (!inQuiz()) {
        $("search").value = "";
        renderChoices();
        syncChoices(true);
      }
    }
    compact.onchange = placeLibrary;
    $("pick").onclick = () => {
      if ($("search").value) {
        $("search").value = "";
        renderChoices();
      }
      sheet.showModal();
      syncChoices(true);
    };
    $("closeLibrary").onclick = () => sheet.close();
    // Backdrop dismissal for browsers without closedby support.
    sheet.onclick = (event) => {
      if (event.target !== sheet) return;
      const r = sheet.getBoundingClientRect();
      if (
        event.clientY < r.top ||
        event.clientY > r.bottom ||
        event.clientX < r.left ||
        event.clientX > r.right
      )
        sheet.close();
    };
    $("helpBtn").onclick = () => $("help").showModal();
    const enlarged = $("enlarged");
    $("zoomBtn").onclick = () => {
      if (enlarged.open) return enlarged.close();
      enlarged.append($("chest"));
      $("zoomBtn").title = "Close enlarged anatomy";
      $("zoomBtn").setAttribute("aria-label", $("zoomBtn").title);
      setIcon($("zoomBtn"), "x");
      enlarged.showModal();
    };
    enlarged.onclose = () => {
      enlarged.before($("chest"));
      $("zoomBtn").title = "Expand anatomy";
      $("zoomBtn").setAttribute("aria-label", $("zoomBtn").title);
      setIcon($("zoomBtn"), "zoom-in");
      $("zoomBtn").focus({ preventScroll: true });
    };

    $("prevBtn").onclick = () => step(-1);
    $("nextBtn").onclick = () => step(1);
    const fold = (id, show) => {
      $(id === "tech" ? "techBtn" : "ctlBtn").setAttribute(
        "aria-expanded",
        show,
      );
      $(id).hidden = !show;
      if (show) reveal($(id));
      page = -1;
      drawCursor();
    };
    $("techBtn").onclick = () => fold("tech", $("tech").hidden);
    $("ctlBtn").onclick = () => fold("controls", $("controls").hidden);
    $("rateBtn").onclick = () => {
      fold("controls", true);
      $("rate").focus();
    };
    $("whereBtn").onclick = () => {
      st.where = !st.where;
      drawBody();
      renderSites();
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
      setIcon($("themeBtn"), light ? "moon" : "sun");
      document.querySelector('meta[name="theme-color"]').content = ink("bg");
      $("themeBtn").title = light
        ? "Switch to dark theme"
        : "Switch to light theme";
      $("themeBtn").setAttribute("aria-label", $("themeBtn").title);
    }
    $("themeBtn").onclick = () => {
      root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
      store.set("lung-theme", root.dataset.theme);
      syncTheme();
      page = -1;
      drawCursor();
      if ($("expand") && !onPatient()) drawExpanded($("expand"), subject());
    };
    document.addEventListener("keydown", (e) => {
      if (
        $("help").open ||
        sheet.open ||
        e.key !== " " ||
        e.target.closest("button, input, select, a")
      )
        return;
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
    if (compact.matches) sheet.append($("picker"));
    buildChest();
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
