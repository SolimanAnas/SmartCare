/**
 * SmartCare Lung Anatomy
 * One illustration, two views: the source of a sound, or the chest with its
 * listening sites. Overlays show where a sound arises and how. Every movement
 * is driven by the position in the audio being played, passed to update();
 * nothing here runs on its own clock.
 */
const LungAnatomy = (() => {
  "use strict";

  const NS = "http://www.w3.org/2000/svg";
  const add = (parent, tag, attrs) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    parent.append(n);
    return n;
  };

  // Airways traced over the illustration, in its own 1200-unit space. The
  // patient's right is on the left of the picture.
  const TRACHEA = "M597 235V535";
  const MAIN = [
    "M590 545C560 585 520 615 490 652",
    "M606 545C640 585 690 598 735 625",
  ];
  const LOWER = [
    "M490 652C455 720 432 790 408 855C390 915 372 955 348 995",
    "M735 625C775 680 800 740 830 800C850 845 870 885 895 925",
  ];
  const UPPER = [
    "M490 640C462 590 448 550 442 490",
    "M738 612C775 580 775 540 765 490",
    "M478 640C420 628 370 640 320 655",
    "M745 612C800 610 840 625 885 640",
  ];
  const SEGMENTS = [
    "M412 765C360 775 320 795 285 820",
    "M456 735C470 800 490 850 505 890",
    "M800 725C840 730 875 735 905 728",
    "M806 750C800 810 785 850 770 890",
  ];
  const LEFT_LUNG =
    "M690 352C640 355 640 460 641 560C622 660 636 745 690 805C745 865 742 890 718 935L690 990C645 985 636 1025 664 1050C800 1048 900 1110 978 1150C1012 1140 1016 1010 1010 900C1000 760 955 590 895 495C835 405 760 348 690 352Z";
  // Outer edge of the left lung, where the two pleural layers meet.
  const PLEURA =
    "M950 640C985 735 1008 850 1013 955C1015 1035 1006 1095 988 1143";

  // Small airways at both bases: one lights up per crackle.
  const BASE_DOTS = [
    [262, 1010], [310, 1040], [232, 940], [355, 1050], [286, 900], [250, 1070],
    [420, 985], [338, 965], [905, 1040], [945, 1000], [860, 1030], [965, 1070],
    [915, 965], [830, 985], [955, 930], [880, 1070],
  ]; // prettier-ignore
  const BRONCHI_DOTS = [
    [455, 730], [770, 680], [425, 800], [815, 765], [398, 880], [845, 840],
    [372, 945], [880, 900], [470, 780], [800, 800],
  ]; // prettier-ignore

  // What each sound shows. `glow` marks the region, `flow` moving air,
  // `pinch` a narrowed airway as [x, y, angle], `pops` airways opening.
  const SCENES = {
    vesicular: { glow: UPPER.concat(LOWER, SEGMENTS), flow: true, at: [830, 625] },
    bronchovesicular: { glow: MAIN, flow: true, at: [700, 606] },
    bronchial: { glow: [TRACHEA].concat(MAIN), flow: true, at: [625, 440] },
    tracheal: { glow: [TRACHEA], flow: true, at: [625, 340] },
    diminished: { veil: 0.42, flow: 0.3, at: [900, 940] },
    absent: { still: true, at: [860, 640] },
    wheeze: { pinch: [[772, 684, 58]], type: "wheeze", flow: true, at: [790, 672] },
    wheezeMono: { pinch: [[826, 792, 62]], type: "wheeze", flow: true, at: [846, 780] },
    wheezeInsp: { pinch: [[530, 612, 132], [680, 600, 25]], type: "wheeze", flow: true, at: [690, 585] },
    wheezePoly: {
      pinch: [[530, 612, 132], [680, 600, 25], [447, 742, 112], [772, 684, 58]],
      type: "wheeze", flow: true, at: [690, 585],
    },
    rhonchi: { mucus: true, type: "rhonchus", flow: true, at: [780, 690] },
    stridor: { ring: true, pinch: [[597, 212, 90, 0.72]], type: "stridor", flow: true, at: null },
    squawk: { pops: [[905, 1010]], type: "squawk", wave: true, also: "fine", flow: true, at: [905, 990] },
    fine: { pops: BASE_DOTS, type: "fine", flow: true, at: [945, 985] },
    coarse: { pops: BRONCHI_DOTS, type: "coarse", bubbles: true, flow: true, at: [830, 765] },
    rub: { rub: true, type: "rub", at: [1000, 850] },
  }; // prettier-ignore

  function create(svg) {
    // ── STATIC ART ──────────────────────────────────────────────
    const torso = add(svg, "g", { class: "torso-art" });
    add(torso, "path", {
      class: "skin",
      d: "M144 -30V0C146 28 142 44 122 53C92 64 42 62 20 92C4 116 2 150 0 190V334H360V190C358 150 356 116 340 92C318 62 268 64 238 53C218 44 214 28 216 0V-30Z",
    });
    add(torso, "path", {
      class: "skin line",
      d: "M36 158C44 210 48 262 44 334M324 158C316 210 312 262 316 334",
    });
    const art = add(svg, "g", {});
    const lungs = add(art, "g", { class: "lungs" });
    const box = { x: 170, y: 20, width: 860, height: 1140 };
    const lungArt = add(lungs, "image", {
      href: "../images/lung-sounds-lungs.webp",
      ...box,
    });
    const inLungs = add(lungs, "g", {});
    const trunk = add(art, "g", {});
    add(trunk, "image", {
      href: "../images/lung-sounds-airway.webp",
      x: 480,
      y: 20,
      width: 240,
      height: 570,
    });
    const onArt = add(art, "g", {});
    const bones = add(svg, "g", { class: "bones" });
    const right = add(svg, "text", { class: "side" });
    const left = add(svg, "text", { class: "side" });
    const callout = add(svg, "g", { class: "callout" });

    let scene = null; // the overlay on show, with its moving parts
    let view = {};

    // Ribs as mirrored arcs, plus the landmarks of each side.
    function drawBones(back) {
      let ribs = "";
      for (let i = 0; i < 8; i++) {
        const y = 92 + i * 23,
          reach = 92 + i * 7,
          drop = back ? 26 : 20;
        [-1, 1].forEach((s) => {
          ribs += back
            ? `M${180 + s * 12} ${y - 8}Q${180 + s * reach * 0.8} ${y - 6} ${180 + s * reach} ${y + drop}`
            : `M${180 + s * 14} ${y + 14}Q${180 + s * reach * 0.7} ${y + 24} ${180 + s * reach} ${y - 8}`;
        });
      }
      const marks = back
        ? "M180 40V300M86 92L158 98L132 188Q98 150 86 92ZM274 92L202 98L228 188Q262 150 274 92Z"
        : "M172 74H188V206L180 220L172 206ZM168 72Q120 58 62 72M192 72Q240 58 298 72";
      bones.replaceChildren();
      add(bones, "path", { d: ribs, "stroke-width": 5 });
      add(bones, "path", { d: marks, "stroke-width": back ? 5 : 6 });
    }

    // ── OVERLAYS ────────────────────────────────────────────────
    const clear = () => {
      scene = null;
      [inLungs, onArt, callout].forEach((g) => g.replaceChildren());
      lungArt.style.opacity = "";
      svg.removeAttribute("data-scene");
    };

    function airflow(parent, paths, strength) {
      return paths.map((d) =>
        add(parent, "path", { d, class: "flow", opacity: strength }),
      );
    }

    // Two walls closing on an airway, drawn across its direction.
    function pinch(parent, [x, y, angle, size = 1]) {
      const g = add(parent, "g", {
        transform: `translate(${x} ${y}) rotate(${angle}) scale(${size})`,
      });
      if (size === 1) add(g, "circle", { class: "spot", r: 60 });
      return [-1, 1].map((s) => ({
        s,
        node: add(g, "path", {
          class: "pinch",
          d: `M-44 ${s * 31}Q0 ${s * -13} 44 ${s * 31}Z`,
        }),
      }));
    }

    // A saw-tooth line following a path: the roughened pleura.
    function rough(parent, d, out, cls) {
      const guide = add(parent, "path", { d, class: "guide" });
      const len = guide.getTotalLength();
      let path = "";
      for (let i = 0; i * 13 <= len; i++) {
        const a = guide.getPointAtLength(i * 13),
          b = guide.getPointAtLength(Math.min(len, i * 13 + 1)),
          z = guide.getPointAtLength(Math.max(0, i * 13 - 1));
        const dx = b.x - z.x,
          dy = b.y - z.y,
          m = Math.hypot(dx, dy) || 1;
        const o = out + (i % 2 ? 6 : -6);
        path += `${i ? "L" : "M"}${(a.x + (dy / m) * o).toFixed(1)} ${(a.y - (dx / m) * o).toFixed(1)}`;
      }
      guide.remove();
      return add(parent, "path", { d: path, class: "pleura " + cls });
    }

    /** Show where sound `key` arises, or nothing at all when it is null. */
    function setScene(key, sound) {
      clear();
      const def = key && SCENES[key];
      if (!def || view.torso) return;
      svg.dataset.scene = key;
      svg.dataset.tone = sound.tone;
      scene = { def, flow: [], pinch: [], pops: [], blobs: [] };
      const f = def.flow === true ? 0.9 : def.flow || 0;
      (def.glow || []).forEach((d) =>
        add(d === TRACHEA ? onArt : inLungs, "path", { d, class: "glow" }),
      );
      if (def.veil) lungArt.style.opacity = def.veil;
      if (def.still) add(inLungs, "path", { d: LEFT_LUNG, class: "still" });
      if (f)
        scene.flow = airflow(onArt, [TRACHEA], f).concat(
          airflow(inLungs, MAIN.concat(LOWER, UPPER), f),
        );
      if (def.still)
        scene.flow = airflow(onArt, [TRACHEA], 0.9).concat(
          airflow(inLungs, [MAIN[0], LOWER[0], UPPER[0], UPPER[2]], 0.9),
        );
      if (def.ring)
        scene.ring = add(onArt, "circle", {
          class: "ring",
          cx: 597,
          cy: 135,
          r: 112,
        });
      (def.pinch || []).forEach((p) =>
        scene.pinch.push(...pinch(def.ring ? onArt : inLungs, p)),
      );
      if (def.mucus)
        [
          [500, 640], [455, 725], [425, 810], [700, 610], [772, 690], [822, 785],
        ].forEach(([cx, cy], i) =>
          scene.blobs.push(
            add(inLungs, "ellipse", {
              class: "mucus", cx, cy, rx: 21 - (i % 3) * 3, ry: 12,
            }),
          ),
        ); // prettier-ignore
      (def.pops || []).forEach(([cx, cy]) =>
        scene.pops.push(
          add(inLungs, "circle", {
            class: def.bubbles ? "pop bubble" : "pop",
            cx,
            cy,
            r: def.bubbles ? 15 : def.wave ? 13 : 10,
          }),
        ),
      );
      if (def.also)
        scene.also = [[868, 1035], [945, 1040], [880, 975], [945, 965], [915, 1060]].map(
          ([cx, cy]) => add(inLungs, "circle", { class: "pop minor", cx, cy, r: 7 }),
        ); // prettier-ignore
      if (def.wave)
        scene.wave = add(inLungs, "circle", {
          class: "ring",
          cx: 905,
          cy: 1010,
          r: 20,
        });
      if (def.rub) {
        scene.outer = rough(onArt, PLEURA, 21, "outer");
        scene.inner = rough(inLungs, PLEURA, 3, "inner");
      }
      // The name of the place, always in the same corner, joined to it.
      const label = sound.source.label;
      if (def.at) {
        const foot = 100 + 48 * label.length;
        add(callout, "path", {
          d: `M800 ${foot}L${def.at[0]} ${def.at[1]}`,
        });
        add(callout, "circle", { cx: def.at[0], cy: def.at[1], r: 9 });
      } else add(callout, "path", { d: "M711 122H770" });
      const text = add(callout, "text", { x: 785, y: 136 });
      label.forEach((line, i) => {
        add(text, "tspan", { x: 785, dy: i ? 48 : 0 }).textContent = line;
      });
    }

    function setView(torsoOn, back) {
      view = { torso: torsoOn, back };
      svg.setAttribute("viewBox", torsoOn ? "0 -24 360 354" : "30 8 1140 1160");
      torso.style.display = bones.style.display = torsoOn ? "" : "none";
      art.setAttribute(
        "transform",
        !torsoOn
          ? ""
          : (back ? "translate(360 0) scale(-1 1) " : "") +
              "translate(6.9 -28) scale(.29)",
      );
      trunk.style.opacity = torsoOn && back ? 0.45 : "";
      svg.classList.toggle("in-torso", torsoOn);
      const put = (n, x, y, t) => {
        n.setAttribute("x", x);
        n.setAttribute("y", y);
        n.textContent = t;
      };
      put(right, torsoOn ? 14 : 200, torsoOn ? 318 : 430, back ? "L" : "R");
      put(left, torsoOn ? 338 : 985, torsoOn ? 318 : 430, back ? "R" : "L");
      if (torsoOn) {
        drawBones(back);
        clear();
      }
    }

    /**
     * Follow the audio. `u` is seconds into breath `b` of signal `sig`,
     * `volume` how full the lungs are, 0 to 1. With `calm` set nothing moves:
     * the markers simply stay on.
     */
    function update(sig, b, u, volume, calm, running) {
      const grow = calm ? 0 : volume;
      lungs.style.transform = `scale(${1 + 0.026 * grow},${1 + 0.042 * grow})`;
      if (!scene) return;
      const { def } = scene;
      const t = b * sig.T + u;
      const of = (type) =>
        sig.events.filter((e) => e.b === b && e.type === type);
      const events = def.type ? of(def.type) : [];
      const on = events.some((e) => t >= e.t && t < e.t + e.d);
      const steady = calm || !running;
      svg.classList.toggle("sounding", steady || on);

      scene.flow.forEach((n) => {
        n.style.strokeDashoffset = calm ? 0 : -190 * volume;
      });
      // Real walls vibrate hundreds of times a second; this is slowed to 8.
      const shake = !steady && on ? Math.sin(2 * Math.PI * 8 * u) : 0;
      const shut = steady || on ? 1 : 0;
      scene.pinch.forEach((p) => {
        p.node.style.transform = `translateY(${-p.s * (4 * shut + 4 * shake)}px)`;
      });
      if (scene.ring) scene.ring.style.strokeWidth = 7 + 2 * shake;
      scene.blobs.forEach((n, i) => {
        n.style.transform = `translate(${shake * (i % 2 ? 3 : -3)}px,${-10 * grow}px)`;
      });
      const burst = (nodes, list) =>
        nodes.forEach((n, i) => {
          let hit = 0;
          list.forEach((e, k) => {
            const since = t - e.t;
            if (k % nodes.length === i && since >= 0)
              hit = Math.max(hit, Math.exp(-Math.max(0, since - e.d) / 0.09));
          });
          const v = steady ? 0.75 : hit;
          n.style.opacity = 0.16 + 0.84 * v;
          n.style.transform = `scale(${0.6 + (calm ? 0.4 : 0.7 * v)})`;
        });
      burst(scene.pops, events);
      if (scene.also) burst(scene.also, of(def.also));
      if (scene.wave) {
        const e = events[0];
        const k = e ? (t - e.t) / 0.35 : -1;
        const live = !steady && k >= 0 && k < 1;
        scene.wave.style.opacity = live ? 1 - k : steady ? 0.7 : 0;
        scene.wave.style.transform = `scale(${live ? 1 + 2 * k : 1.8})`;
      }
      if (scene.inner)
        // The lung's own surface slides down past the chest wall's.
        scene.inner.style.transform = `translateY(${22 * grow}px)`;
    }

    return { setView, setScene, update };
  }

  return { create, SCENES };
})();
