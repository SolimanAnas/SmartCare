(() => {
  'use strict';
  const {tracks,references,reporting} = window.JciaContent;
  const shell = document.getElementById('main');
  const selector = document.getElementById('selector');
  const curriculum = document.getElementById('curriculum');
  const modules = document.getElementById('modules');
  const progress = document.getElementById('progress');
  const trackTitle = document.getElementById('track-title');
  const headings = ['International Patient Safety Goals (IPSG)', 'Infection Prevention Bundles', 'Accreditation & Standards', 'Incident Reporting', 'Tracer Practice & Quiz'];

  function el(tag,text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function getProgress(key) {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || '[]');
      return new Set(Array.isArray(saved) ? saved.filter(n => Number.isInteger(n) && n >= 0 && n < headings.length) : []);
    } catch (_) { return new Set(); }
  }
  function makeQuiz(track) {
    const wrap = el('div');
    wrap.append(el('h3','Case: The interrupted transfer'),el('p',track.scenario));
    track.questions.forEach(([question,options,correct,rationale],n) => {
      const set = el('fieldset');
      set.append(el('legend',question));
      options.forEach((option,i) => {
        const label = el('label');
        label.className = 'option';
        const radio = el('input');
        radio.type = 'radio';
        radio.name = 'jcia-question-' + n;
        radio.value = String(i);
        label.append(radio,el('span',option));
        set.append(label);
      });
      const button = el('button','Check answer');
      button.type = 'button';
      const feedback = el('p');
      feedback.className = 'feedback';
      feedback.setAttribute('role','status');
      feedback.hidden = true;
      button.addEventListener('click',() => {
        const choice = set.querySelector('input:checked');
        feedback.hidden = false;
        feedback.textContent = !choice ? 'Select an answer first.' :
          (Number(choice.value) === correct ? 'Correct. ' : 'Not quite. ') + rationale;
      });
      set.append(button,feedback);
      wrap.append(set);
    });
    const refs = el('ul');
    refs.className = 'source-list';
    for (const code of track.sources) {
      const [label,url] = references[code];
      const link = el('a',label);
      link.href = url;
      const li = el('li');
      li.append(link);
      refs.append(li);
    }
    wrap.append(el('h3','Public references'),refs);
    return wrap;
  }
  function infographic(title, note, src, alt, handout, source) {
    const card = el('article');
    card.className = 'poster-card';
    const file = handout ? 'handouts/' + handout : src;
    const view = el('a');
    view.className = 'poster-preview';
    view.href = file;
    view.target = '_blank';
    view.rel = 'noopener noreferrer';
    view.setAttribute('aria-label', 'View full-size poster: ' + title + ' (new tab)');
    const img = el('img');
    img.src = src;
    img.alt = alt;
    img.width = 1536;
    img.height = 2048;
    img.loading = 'lazy';
    img.decoding = 'async';
    view.append(img);
    const body = el('div');
    body.className = 'poster-body';
    const heading = el('h3',title);
    if (!handout) {
      const tag = el('span','Earlier numbering');
      tag.className = 'poster-tag';
      body.append(tag);
    }
    body.append(heading);
    const dl = el('a','Download');
    dl.className = 'download-handout';
    dl.href = file;
    dl.download = handout || src;
    dl.setAttribute('aria-label','Download ' + title);
    body.append(dl);
    const notes = el('details');
    notes.className = 'poster-note';
    notes.append(el('summary','Study notes'),el('p',note));
    if (source) {
      const evidence = el('a',source[0]);
      evidence.href = source[1];
      notes.append(evidence);
    }
    body.append(notes);
    card.append(view,body);
    return card;
  }
  function ipsgReference(id) {
    return id === 'hospital' ? infographic(
      'Hospital patient safety goals',
      'The supplied infographic uses earlier six-goal numbering. In the hospital 8th edition, falls are taught under AOP.02.00. Use the current lessons below for numbering and follow local policy for handovers, medication checks and fall precautions.',
      'hospital-ipsg-reference.webp',
      'Earlier infographic illustrating patient identification, communication, medication safety, procedural safety, infection prevention and falls.'
    ) : infographic(
      'EMS patient safety goals',
      'This transport illustration omits surgical IPSG 4, which is not applicable in the cited transport edition. Follow your service’s approved identifiers, handover format, medication safeguards and fall tools. These examples are not universal requirements.',
      'ems-ipsg-reference.webp',
      'Prehospital infographic illustrating patient identification, handovers, medication safety, infection prevention, falls, and vehicle safety.',
      'prehospital-ipsg.jpg'
    );
  }
  function bundlesReference() {
    return infographic(
      'Infection prevention bundles',
      'Study aid, not a procedure checklist. VAP means ventilator-associated pneumonia; VAE is a separate surveillance definition. Positioning, sedation or breathing trials, suctioning and antiseptic use depend on the patient, device and approved unit protocols.',
      'hospital-bundles-reference.webp',
      'Infographic reviewing prevention measures for urinary catheter infections, central line infections, ventilator-associated complications and surgical site infections.',
      'hospital-infection-prevention-bundles.jpg'
    );
  }
  function detailedBundlesReference() {
    return infographic(
      'Detailed hospital HAI handout',
      'Revised educational handout, not an accreditation checklist or a bedside protocol. Routine chlorhexidine oral care is not recommended for adult VAP prevention; this is distinct from skin antisepsis.',
      'handouts/hospital-hai-study-handout.svg',
      'Detailed hospital study handout on CLABSI, CAUTI, VAP and VAE, and surgical site infection prevention.',
      'hospital-hai-study-handout.svg',
      ['Evidence: SHEA ventilator prevention guidance', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10903147/']
    );
  }
  function goalHandout(art) {
    if (art === 'ipsg-communication') return infographic(
      'Structured handoffs',
      'Illustrated study aid. SBAR is one option, not a universal requirement. Use the format, read-back process and documentation required by your service or facility, and confirm who assumes responsibility.',
      'handouts/structured-handoffs-preview.webp',
      'Infographic about SBAR, transitions of care, read-back and transfer documentation.',
      'structured-handoffs.jpg',
      ['Evidence: AHRQ TeamSTEPPS communication tools', 'https://www.ahrq.gov/teamstepps-program/curriculum/communication/overview/index.html']
    );
    if (art === 'ipsg-medication') return infographic(
      'High-alert meds & LASA',
      'Illustrated study aid. Use your organization’s high-alert and look-alike/sound-alike lists. Independent double-checks are a targeted safeguard for selected high-risk processes, not a universal requirement for every dose.',
      'handouts/high-alert-lasa-preview.webp',
      'Infographic about high-alert and look-alike/sound-alike medication safeguards.',
      'high-alert-lasa.jpg',
      ['Evidence: ISMP high-alert medication list', 'https://www.ismp.org/system/files/resources/2024-01/ISMP_HighAlert_AcuteCare_List_010924_MS5760.pdf']
    );
    return null;
  }
  function selectTrack(id) {
    if (!Object.prototype.hasOwnProperty.call(tracks,id)) return;
    const track = tracks[id];
    const key = 'smartcare-jcia-progress-v1-' + id;
    const done = getProgress(key);
    const refresh = () => { progress.textContent = done.size + ' of ' + headings.length + ' modules marked reviewed on this device'; };
    trackTitle.textContent = track.title;
    document.getElementById('track-description').textContent = track.description;
    const posters = id === 'hospital' ? [bundlesReference(), ipsgReference(id)] : [ipsgReference(id)];
    posters.push(goalHandout('ipsg-communication'), goalHandout('ipsg-medication'));
    if (id === 'hospital') posters.push(detailedBundlesReference());
    document.getElementById('poster-grid').replaceChildren(...posters);
    modules.replaceChildren();
    headings.forEach((heading,n) => {
      const detail = el('details');
      detail.open = n === 0;
      detail.append(el('summary',(n + 1) + '. ' + heading));
      const body = el('div');
      body.className = 'module-body';
      if (n === headings.length - 1) body.append(makeQuiz(track));
      else {
        [track.goals,track.bundles,track.standards,reporting][n].forEach(([title,copy,art]) => {
          const lesson = el('section');
          lesson.className = 'lesson';
          const heading = el('h3',title);
          if (art) {
            const icon = el('span');
            const family = art.startsWith('ipsg-') ? 'ipsg-icon' :
              (art.startsWith('governance-') ? 'governance-icon' : 'bundle-icon');
            const artwork = art.replace(/^(?:ipsg|governance)-/, '');
            icon.className = family + ' ' + family + '--' + artwork;
            if (id === 'ems' && family === 'ipsg-icon') icon.classList.add('ipsg-icon--ems');
            icon.setAttribute('aria-hidden','true');
            heading.className = 'bundle-heading';
            heading.prepend(icon);
          }
          lesson.append(heading,el('p',copy));
          body.append(lesson);
        });
      }
      const button = el('button','Mark reviewed');
      button.type = 'button';
      button.className = 'complete';
      button.setAttribute('aria-label','Mark module ' + (n + 1) + ' reviewed');
      button.setAttribute('aria-pressed',String(done.has(n)));
      button.addEventListener('click',() => {
        if (done.has(n)) done.delete(n); else done.add(n);
        try { localStorage.setItem(key,JSON.stringify(Array.from(done))); } catch (_) { /* Progress remains available during this visit. */ }
        button.setAttribute('aria-pressed',String(done.has(n)));
        refresh();
      });
      body.append(button);
      detail.append(body);
      modules.append(detail);
    });
    refresh();
    selector.hidden = true;
    curriculum.hidden = false;
    shell.classList.add('has-track');
    trackTitle.focus();
  }
  for (const button of selector.querySelectorAll('[data-track]')) {
    button.addEventListener('click',() => selectTrack(button.dataset.track));
  }
  document.getElementById('switch-track').addEventListener('click',() => {
    curriculum.hidden = true;
    shell.classList.remove('has-track');
    selector.hidden = false;
    document.getElementById('selector-title').focus();
  });
})();
