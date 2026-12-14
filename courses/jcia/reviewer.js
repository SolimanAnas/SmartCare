(() => {
  "use strict";
  const { tracks, references, reporting } = window.JciaContent;
  const shell = document.getElementById("main");
  const selector = document.getElementById("selector");
  const curriculum = document.getElementById("curriculum");
  const modules = document.getElementById("modules");
  const progress = document.getElementById("progress");
  const progressBar = document.getElementById("progress-bar");
  const trackTitle = document.getElementById("track-title");
  const viewer = document.getElementById("poster-viewer");
  const headings = [
    "International Patient Safety Goals (IPSG)",
    "Infection Prevention Bundles",
    "Accreditation & Standards",
    "Incident Reporting",
    "Tracer Practice & Quiz",
  ];
  const progressKey = (id) => "smartcare-jcia-progress-v1-" + id;

  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function getProgress(key) {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "[]");
      return new Set(
        Array.isArray(saved)
          ? saved.filter(
              (n) => Number.isInteger(n) && n >= 0 && n < headings.length,
            )
          : [],
      );
    } catch (_) {
      return new Set();
    }
  }

  // Show saved progress on each setting card so returning learners can resume.
  function refreshChoices() {
    for (const button of selector.querySelectorAll("[data-track]")) {
      const count = getProgress(progressKey(button.dataset.track)).size;
      let badge = button.querySelector(".choice-progress");
      if (!badge) {
        badge = el("span", "", "choice-progress");
        button.append(badge);
      }
      badge.hidden = count === 0;
      badge.textContent =
        count === headings.length
          ? "All modules reviewed"
          : count + " of " + headings.length + " reviewed";
    }
  }

  function makeQuiz(track) {
    const wrap = el("div", undefined, "quiz");
    const total = track.questions.length;
    const results = new Map();
    const score = el("p", "", "quiz-score");
    score.setAttribute("aria-live", "polite");
    const updateScore = () => {
      const correct = Array.from(results.values()).filter(Boolean).length;
      score.textContent =
        results.size === 0
          ? total + " questions · check each answer for instant feedback"
          : correct +
            " of " +
            total +
            " correct · " +
            (total - results.size) +
            " still to check";
      score.classList.toggle("is-complete", results.size === total);
    };
    const caseCard = el("div", undefined, "case-card");
    caseCard.append(
      el("p", "Case study", "eyebrow"),
      el("h3", "The interrupted transfer"),
      el("p", track.scenario),
    );
    wrap.append(caseCard, score);
    track.questions.forEach(([question, options, correct, rationale], n) => {
      const set = el("fieldset", undefined, "question");
      const legend = el("legend");
      legend.append(
        el("span", "Q" + (n + 1), "question-number"),
        document.createTextNode(question),
      );
      set.append(legend);
      const labels = options.map((option, i) => {
        const label = el("label", undefined, "option");
        const radio = el("input");
        radio.type = "radio";
        radio.name = "jcia-question-" + n;
        radio.value = String(i);
        label.append(radio, el("span", option));
        set.append(label);
        return label;
      });
      const button = el("button", "Check answer", "check");
      button.type = "button";
      const feedback = el("p", "", "feedback");
      feedback.setAttribute("role", "status");
      feedback.hidden = true;
      set.addEventListener("change", () => {
        for (const label of labels)
          label.classList.remove("is-correct", "is-wrong");
        feedback.hidden = true;
      });
      button.addEventListener("click", () => {
        const choice = set.querySelector("input:checked");
        feedback.hidden = false;
        feedback.classList.remove("is-correct", "is-wrong");
        if (!choice) {
          feedback.textContent = "Select an answer first.";
          return;
        }
        const right = Number(choice.value) === correct;
        for (const label of labels)
          label.classList.remove("is-correct", "is-wrong");
        labels[correct].classList.add("is-correct");
        if (!right) choice.closest(".option").classList.add("is-wrong");
        feedback.classList.add(right ? "is-correct" : "is-wrong");
        feedback.textContent =
          (right ? "Correct. " : "Not quite. ") + rationale;
        if (!results.has(n)) results.set(n, right);
        updateScore();
      });
      set.append(button, feedback);
      wrap.append(set);
    });
    updateScore();
    const refs = el("ul", undefined, "source-list");
    for (const code of track.sources) {
      const [label, url] = references[code];
      const link = el("a", label);
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      const li = el("li");
      li.append(link);
      refs.append(li);
    }
    wrap.append(el("h3", "Public references", "refs-title"), refs);
    return wrap;
  }

  // Full-size posters open in an in-page viewer; the link still works without it.
  function openViewer(title, file, alt, downloadName) {
    if (!viewer || typeof viewer.showModal !== "function") return false;
    viewer.querySelector("#poster-viewer-title").textContent = title;
    const img = viewer.querySelector("img");
    img.alt = alt;
    img.src = file;
    const dl = viewer.querySelector(".viewer-download");
    dl.href = file;
    dl.download = downloadName;
    dl.setAttribute("aria-label", "Download " + title);
    const full = viewer.querySelector(".viewer-open");
    full.href = file;
    viewer.showModal();
    viewer.querySelector(".viewer-close").focus();
    return true;
  }
  if (viewer) {
    viewer
      .querySelector(".viewer-close")
      .addEventListener("click", () => viewer.close());
    viewer.addEventListener("click", (event) => {
      if (event.target === viewer) viewer.close();
    });
    viewer.addEventListener("close", () => {
      const img = viewer.querySelector("img");
      img.removeAttribute("src");
      img.alt = "";
    });
  }

  function infographic(title, note, src, alt, handout, source) {
    const card = el("article", undefined, "poster-card");
    const file = handout ? "handouts/" + handout : src;
    const view = el("a", undefined, "poster-preview");
    view.href = file;
    view.target = "_blank";
    view.rel = "noopener noreferrer";
    view.setAttribute("aria-label", "View full-size poster: " + title);
    view.addEventListener("click", (event) => {
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.button !== 0
      )
        return;
      if (openViewer(title, file, alt, handout || src)) event.preventDefault();
    });
    const img = el("img");
    img.src = src;
    img.alt = alt;
    img.width = 1536;
    img.height = 2048;
    img.loading = "lazy";
    img.decoding = "async";
    const zoom = el("span", "Enlarge", "poster-zoom");
    zoom.setAttribute("aria-hidden", "true");
    view.append(img, zoom);
    const body = el("div", undefined, "poster-body");
    if (!handout) body.append(el("span", "Earlier numbering", "poster-tag"));
    body.append(el("h3", title));
    const dl = el("a", "Download", "download-handout");
    dl.href = file;
    dl.download = handout || src;
    dl.setAttribute("aria-label", "Download " + title);
    body.append(dl);
    const notes = el("details", undefined, "poster-note");
    notes.append(el("summary", "Study notes"), el("p", note));
    if (source) {
      const evidence = el("a", source[0]);
      evidence.href = source[1];
      evidence.target = "_blank";
      evidence.rel = "noopener noreferrer";
      notes.append(evidence);
    }
    body.append(notes);
    card.append(view, body);
    return card;
  }
  function ipsgReference(id) {
    return id === "hospital"
      ? infographic(
          "Hospital patient safety goals",
          "The supplied infographic uses earlier six-goal numbering. In the hospital 8th edition, falls are taught under AOP.02.00. Use the current lessons below for numbering and follow local policy for handovers, medication checks and fall precautions.",
          "hospital-ipsg-reference.webp",
          "Earlier infographic illustrating patient identification, communication, medication safety, procedural safety, infection prevention and falls.",
        )
      : infographic(
          "EMS patient safety goals",
          "This transport illustration omits surgical IPSG 4, which is not applicable in the cited transport edition. Follow your service’s approved identifiers, handover format, medication safeguards and fall tools. These examples are not universal requirements.",
          "ems-ipsg-reference.webp",
          "Prehospital infographic illustrating patient identification, handovers, medication safety, infection prevention, falls, and vehicle safety.",
          "prehospital-ipsg.jpg",
        );
  }
  function bundlesReference() {
    return infographic(
      "Infection prevention bundles",
      "Study aid, not a procedure checklist. VAP means ventilator-associated pneumonia; VAE is a separate surveillance definition. Positioning, sedation or breathing trials, suctioning and antiseptic use depend on the patient, device and approved unit protocols.",
      "hospital-bundles-reference.webp",
      "Infographic reviewing prevention measures for urinary catheter infections, central line infections, ventilator-associated complications and surgical site infections.",
      "hospital-infection-prevention-bundles.jpg",
    );
  }
  function detailedBundlesReference() {
    return infographic(
      "Detailed hospital HAI handout",
      "Revised educational handout, not an accreditation checklist or a bedside protocol. Routine chlorhexidine oral care is not recommended for adult VAP prevention; this is distinct from skin antisepsis.",
      "handouts/hospital-hai-study-handout.svg",
      "Detailed hospital study handout on CLABSI, CAUTI, VAP and VAE, and surgical site infection prevention.",
      "hospital-hai-study-handout.svg",
      [
        "Evidence: SHEA ventilator prevention guidance",
        "https://pmc.ncbi.nlm.nih.gov/articles/PMC10903147/",
      ],
    );
  }
  function goalHandout(art) {
    if (art === "ipsg-communication")
      return infographic(
        "Structured handoffs",
        "Illustrated study aid. SBAR is one option, not a universal requirement. Use the format, read-back process and documentation required by your service or facility, and confirm who assumes responsibility.",
        "handouts/structured-handoffs-preview.webp",
        "Infographic about SBAR, transitions of care, read-back and transfer documentation.",
        "structured-handoffs.jpg",
        [
          "Evidence: AHRQ TeamSTEPPS communication tools",
          "https://www.ahrq.gov/teamstepps-program/curriculum/communication/overview/index.html",
        ],
      );
    if (art === "ipsg-medication")
      return infographic(
        "High-alert meds & LASA",
        "Illustrated study aid. Use your organization’s high-alert and look-alike/sound-alike lists. Independent double-checks are a targeted safeguard for selected high-risk processes, not a universal requirement for every dose.",
        "handouts/high-alert-lasa-preview.webp",
        "Infographic about high-alert and look-alike/sound-alike medication safeguards.",
        "high-alert-lasa.jpg",
        [
          "Evidence: ISMP high-alert medication list",
          "https://www.ismp.org/system/files/resources/2024-01/ISMP_HighAlert_AcuteCare_List_010924_MS5760.pdf",
        ],
      );
    return null;
  }
  function lessonCard(id, [title, copy, art]) {
    const lesson = el("section", undefined, "lesson");
    const heading = el("h3", title);
    if (art) {
      const icon = el("span");
      const family = art.startsWith("ipsg-")
        ? "ipsg-icon"
        : art.startsWith("governance-")
          ? "governance-icon"
          : "bundle-icon";
      const artwork = art.replace(/^(?:ipsg|governance)-/, "");
      icon.className = family + " " + family + "--" + artwork;
      if (id === "ems" && family === "ipsg-icon")
        icon.classList.add("ipsg-icon--ems");
      icon.setAttribute("aria-hidden", "true");
      heading.className = "bundle-heading";
      heading.prepend(icon);
    }
    lesson.append(heading, el("p", copy));
    return lesson;
  }

  function selectTrack(id) {
    if (!Object.prototype.hasOwnProperty.call(tracks, id)) return;
    const track = tracks[id];
    const key = progressKey(id);
    const done = getProgress(key);
    const details = [];
    const refresh = () => {
      progress.textContent =
        done.size === headings.length
          ? "All " +
            headings.length +
            " modules reviewed on this device. Well done!"
          : done.size +
            " of " +
            headings.length +
            " modules marked reviewed on this device";
      if (progressBar) progressBar.value = done.size;
      details.forEach((detail, n) =>
        detail.classList.toggle("is-done", done.has(n)),
      );
    };
    trackTitle.textContent = track.title;
    document.getElementById("track-description").textContent =
      track.description;
    const posters =
      id === "hospital"
        ? [bundlesReference(), ipsgReference(id)]
        : [ipsgReference(id)];
    posters.push(
      goalHandout("ipsg-communication"),
      goalHandout("ipsg-medication"),
    );
    if (id === "hospital") posters.push(detailedBundlesReference());
    document.getElementById("poster-grid").replaceChildren(...posters);
    document.getElementById("poster-count").textContent =
      posters.length + " posters";
    if (progressBar) progressBar.max = headings.length;
    modules.replaceChildren();
    headings.forEach((heading, n) => {
      const detail = el("details", undefined, "module");
      detail.open = n === 0;
      const isQuiz = n === headings.length - 1;
      const lessons = isQuiz
        ? []
        : [track.goals, track.bundles, track.standards, reporting][n];
      const summary = el("summary", n + 1 + ". " + heading);
      // Shown through CSS so the summary keeps its plain module name.
      summary.dataset.meta = isQuiz
        ? track.questions.length + " questions"
        : lessons.length + " lessons";
      detail.append(summary);
      const body = el("div", undefined, "module-body");
      if (isQuiz) body.append(makeQuiz(track));
      else for (const item of lessons) body.append(lessonCard(id, item));
      const actions = el("div", undefined, "module-actions");
      const button = el("button", "Mark reviewed", "complete");
      button.type = "button";
      button.setAttribute("aria-label", "Mark module " + (n + 1) + " reviewed");
      button.setAttribute("aria-pressed", String(done.has(n)));
      button.addEventListener("click", () => {
        if (done.has(n)) done.delete(n);
        else done.add(n);
        try {
          localStorage.setItem(key, JSON.stringify(Array.from(done)));
        } catch (_) {
          /* Progress remains available during this visit. */
        }
        button.setAttribute("aria-pressed", String(done.has(n)));
        refresh();
      });
      actions.append(button);
      if (n < headings.length - 1) {
        const next = el(
          "button",
          "Next: " + headings[n + 1] + " →",
          "next-module",
        );
        next.type = "button";
        next.addEventListener("click", () => {
          detail.open = false;
          const target = details[n + 1];
          target.open = true;
          target.scrollIntoView({
            block: "start",
            behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
              ? "auto"
              : "smooth",
          });
          target.querySelector("summary").focus({ preventScroll: true });
        });
        actions.append(next);
      }
      body.append(actions);
      detail.append(body);
      details.push(detail);
      modules.append(detail);
    });
    refresh();
    selector.hidden = true;
    curriculum.hidden = false;
    shell.classList.add("has-track");
    window.scrollTo(0, 0);
    trackTitle.focus({ preventScroll: true });
  }
  for (const button of selector.querySelectorAll("[data-track]")) {
    button.addEventListener("click", () => selectTrack(button.dataset.track));
  }
  document.getElementById("switch-track").addEventListener("click", () => {
    curriculum.hidden = true;
    shell.classList.remove("has-track");
    refreshChoices();
    selector.hidden = false;
    document.getElementById("selector-title").focus();
  });
  refreshChoices();
})();
