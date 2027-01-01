/**
 * SmartCare Lung Sounds: clinical content.
 * SOUNDS are single sounds heard in isolation. PATIENTS map a sound recipe to
 * every auscultation site, so moving the stethoscope matters. Each sound's
 * `brief` and `source` say at a glance what is heard and where it arises;
 * lung-anatomy.js draws that place. CLIPS are the
 * audio files; lung-engine.js fits them to each breathing rate.
 *
 * Definitions and timing follow Sarkar et al., "Auscultation of the
 * respiratory system", Ann Thorac Med 2015;10:158-168, checked against the
 * MSD Manual, "Evaluation of the Patient With Pulmonary Issues".
 */
const LUNG_LIBRARY = (() => {
  "use strict";

  // x / y: position on the 360 x 354 chest map (top at y = -24). Anterior view: the
  // patient's right is on the left of the picture. Posterior: the reverse.
  const SITES = {
    trachea: {
      view: "front",
      x: 180,
      y: 26,
      name: "Trachea",
      normal: "tracheal",
    },
    manubrium: {
      view: "front",
      x: 180,
      y: 78,
      name: "Manubrium",
      normal: "bronchial",
    },
    aRU: {
      view: "front",
      x: 126,
      y: 105,
      name: "Right upper, 2nd intercostal space",
      normal: "vesicular",
    },
    aLU: {
      view: "front",
      x: 234,
      y: 105,
      name: "Left upper, 2nd intercostal space",
      normal: "vesicular",
    },
    aRM: {
      view: "front",
      x: 120,
      y: 168,
      name: "Right middle, 4th intercostal space",
      normal: "vesicular",
    },
    aLM: {
      view: "front",
      x: 246,
      y: 168,
      name: "Left middle, 4th intercostal space",
      normal: "vesicular",
    },
    aRL: {
      view: "front",
      x: 95,
      y: 206,
      name: "Right lower, mid-axillary line",
      normal: "vesicular",
    },
    aLL: {
      view: "front",
      x: 265,
      y: 206,
      name: "Left lower, mid-axillary line",
      normal: "vesicular",
    },
    pLU: {
      view: "back",
      x: 143,
      y: 92,
      name: "Left upper back",
      normal: "vesicular",
    },
    pRU: {
      view: "back",
      x: 217,
      y: 92,
      name: "Right upper back",
      normal: "vesicular",
    },
    pLM: {
      view: "back",
      x: 148,
      y: 160,
      name: "Left, between scapula and spine",
      normal: "bronchovesicular",
    },
    pRM: {
      view: "back",
      x: 212,
      y: 160,
      name: "Right, between scapula and spine",
      normal: "bronchovesicular",
    },
    pLL: {
      view: "back",
      x: 112,
      y: 212,
      name: "Left base, back",
      normal: "vesicular",
    },
    pRL: {
      view: "back",
      x: 248,
      y: 212,
      name: "Right base, back",
      normal: "vesicular",
    },
  };

  // ── AUDIO CLIPS ─────────────────────────────────────────────
  // One breath each, added sounds with the file's own breath sound in them.
  // Phase ends and event times were measured from the files.
  const CLIPS = {
    vesicular: {
      file: "vesicular.wav",
      period: 4,
      ti: 1.6,
      aud: 0.4,
      level: 0.55,
    },
    bronchovesicular: {
      file: "bronchovesicular.wav",
      period: 4,
      ti: 1.79,
      level: 0.8,
    },
    bronchial: { file: "bronchial.wav", period: 4, ti: 1.39, level: 0.8 },
    tracheal: { file: "tracheal.wav", period: 4, ti: 1.77, level: 1 },
    wheezeMono: {
      file: "wheeze-monophonic.wav",
      period: 4,
      ti: 1.63,
      events: [["wheeze", 1.7, 2.05]],
    },
    wheezePoly: {
      file: "wheeze-polyphonic.wav",
      period: 4,
      ti: 1.63,
      events: [["wheeze", 1.7, 2.05]],
    },
    wheezeInsp: {
      file: "wheeze-inspiratory.wav",
      period: 4,
      ti: 1.63,
      events: [["wheeze", 0.4, 1.1]],
    },
    squawk: {
      file: "squawk.wav",
      period: 4,
      ti: 1.64,
      events: [["squawk", 1.19, 0.17]],
    },
    wheeze: {
      file: "wheeze.wav",
      ti: 1.04,
      events: [["wheeze", 1.07, 2.3]],
    },
    rhonchi: {
      file: "rhonchi.wav",
      ti: 1.31,
      events: [
        ["rhonchus", 0.18, 1.05],
        ["rhonchus", 1.42, 1.7],
      ],
    },
    stridor: {
      file: "stridor.wav",
      ti: 1.21,
      events: [
        ["stridor", 0.47, 0.67],
        ["stridor", 1.27, 0.47],
      ],
    },
    fine: {
      file: "fine-crackles.wav",
      ti: 1.31,
      events: [
        0.734, 0.761, 0.796, 0.828, 0.857, 0.887, 0.93, 0.962, 1.007, 1.039,
        1.088, 1.113, 1.137, 1.181, 1.205, 1.258,
      ].map((t) => ["fine", t, 0.005]),
    },
    coarse: {
      file: "coarse-crackles.wav",
      ti: 1.3,
      events: [
        0.234, 0.259, 0.315, 0.393, 0.51, 0.594, 0.722, 0.813, 0.845, 0.89,
        0.931, 0.965, 1.685, 1.753, 2.173,
      ].map((t) => ["coarse", t, 0.012]),
    },
    rub: {
      file: "pleural-rub.wav",
      period: 4,
      ti: 1.64,
      events: [
        ["rub", 0.29, 0.21],
        ["rub", 0.59, 0.22],
        ["rub", 0.92, 0.27],
        ["rub", 1.23, 0.17],
        ["rub", 2.01, 0.26],
        ["rub", 2.44, 0.39],
        ["rub", 2.9, 0.33],
        ["rub", 3.27, 0.17],
      ],
    },
  };
  // Rate and I:E at which a clip needs no stretching (see timing()).
  const NATURAL = {};
  Object.keys(CLIPS).forEach((k) => {
    const c = CLIPS[k];
    c.period = c.period || 3.75;
    c.end = 0.955 * c.period;
    NATURAL[k] = { rr: 60 / c.period, ie: c.end / c.ti - 1 };
  });
  const clip = (name, amp) => ({ type: "clip", name, amp });

  const at = (site, extra) =>
    Object.assign({ breath: SITES[site].normal }, extra);

  // ── SOUNDS ──────────────────────────────────────────────────
  const SOUNDS = {
    vesicular: {
      name: "Vesicular",
      brief: "Soft, low rustle · most of the chest",
      source: {
        title: "Air moving through open airways",
        text: "Listen for a soft rustle, longer and stronger on breathing in.",
        when: "No gap between the phases",
        label: ["Lobar and", "segmental airways"],
      },
      group: "Normal",
      tone: "normal",
      recipe: { breath: "vesicular" },
      rr: NATURAL.vesicular.rr,
      ie: NATURAL.vesicular.ie,
      sites: [
        "aRU",
        "aLU",
        "aRM",
        "aLM",
        "aRL",
        "aLL",
        "pRU",
        "pLU",
        "pRL",
        "pLL",
      ],
      listen:
        "A soft, low-pitched rustle that builds through inspiration, runs straight into expiration and fades out early.",
      facts: [
        ["Pitch", "Low; energy falls away above 100–200 Hz"],
        ["Timing", "Inspiration sounds longer than expiration, no gap"],
        ["Best heard", "Most of the chest wall, front and back"],
      ],
      why: "Turbulent flow in the larger airways, filtered by air-filled lung and the chest wall, which strip out the higher frequencies.",
      causes: [
        "Normal over the peripheral lung",
        "Louder in children and thin adults",
        "Quieter with obesity or shallow breathing",
      ],
      act: "Compare the same spot on each side. A difference between sides matters more than overall loudness.",
      alike: [
        [
          "bronchial",
          "Bronchial is louder, hollow, with a gap and a long expiration.",
        ],
        ["diminished", "Same quality, but much quieter."],
      ],
    },
    bronchovesicular: {
      name: "Bronchovesicular",
      brief: "Medium pitch · both phases about equal",
      source: {
        title: "Between vesicular and bronchial",
        text: "Listen for breathing in and out that last about the same time.",
        when: "Normal between the shoulder blades and near the upper sternum",
        label: ["Near the", "main bronchi"],
      },
      group: "Normal",
      tone: "normal",
      recipe: { breath: "bronchovesicular" },
      rr: NATURAL.bronchovesicular.rr,
      ie: NATURAL.bronchovesicular.ie,
      sites: ["pRM", "pLM"],
      listen:
        "Between vesicular and bronchial in pitch and loudness. Inspiration and expiration last about the same time.",
      facts: [
        ["Pitch", "Intermediate"],
        ["Timing", "Inspiration and expiration about equal"],
        ["Best heard", "Beside the upper sternum and between the scapulae"],
      ],
      why: "The main bronchi lie close to the chest wall here, so less of the sound is filtered out.",
      causes: [
        "Normal near the main bronchi",
        "Abnormal at the lung edges: think early consolidation",
      ],
      act: "Heard away from the central chest, treat it as a clue to consolidation and compare sides.",
      alike: [
        ["vesicular", "Vesicular is softer and its expiration fades early."],
        ["bronchial", "Bronchial is louder with a clear gap between phases."],
      ],
    },
    bronchial: {
      name: "Bronchial",
      brief: "Hollow and louder · normal only centrally",
      source: {
        title: "Large-airway sound, little filtered",
        text: "Over the outer chest, it suggests solid lung is carrying central sound to the surface.",
        when: "Breathing out is longer, after a short gap",
        label: ["Trachea and", "main bronchi"],
      },
      group: "Normal",
      tone: "caution",
      pill: "Depends on site",
      recipe: { breath: "bronchial" },
      rr: NATURAL.bronchial.rr,
      ie: NATURAL.bronchial.ie,
      sites: ["manubrium"],
      listen:
        "Hollow, like air blown through a tube. Notice the short silence after inspiration, then a louder, longer expiration.",
      facts: [
        ["Pitch", "High, with a hollow resonance"],
        ["Timing", "Expiration longer than inspiration, distinct gap"],
        ["Best heard", "Over the manubrium"],
      ],
      why: "Airless, solid lung carries the higher-pitched airway sound to the chest wall instead of filtering it.",
      causes: [
        "Normal over the manubrium",
        "Elsewhere: consolidation, as in lobar pneumonia",
        "Just above a pleural effusion",
        "Collapse with a patent bronchus, dense fibrosis",
      ],
      act: "Over peripheral lung this is abnormal. Look for fever, dull percussion and crackles, and check oxygenation.",
      alike: [
        ["tracheal", "Tracheal is harsher and louder, with equal phases."],
        ["vesicular", "Vesicular has no gap and a short expiration."],
      ],
    },
    tracheal: {
      name: "Tracheal",
      brief: "Harsh, hollow and loud · over the neck",
      source: {
        title: "Turbulent air in the windpipe",
        text: "Listen for a loud rush of air without a musical note.",
        when: "Both phases about equal, with a gap between",
        label: ["Trachea"],
      },
      group: "Normal",
      tone: "normal",
      recipe: { breath: "tracheal" },
      rr: NATURAL.tracheal.rr,
      ie: NATURAL.tracheal.ie,
      sites: ["trachea"],
      listen:
        "Loud, harsh airflow in both phases with a clear gap between them. This is what unfiltered airway sound is like.",
      facts: [
        ["Pitch", "Broad, 100–1500 Hz, falling off above about 800 Hz"],
        ["Timing", "Both phases equal, with a distinct gap"],
        ["Best heard", "Over the trachea, above the sternal notch"],
      ],
      why: "The stethoscope sits almost on the airway, so there is no lung in between to filter the sound.",
      causes: [
        "Normal over the trachea",
        "A tonal, musical note here suggests stridor",
      ],
      act: "Listen at the neck when you suspect upper airway obstruction, or to tell stridor from wheeze.",
      alike: [
        ["bronchial", "Bronchial is softer and its expiration is longer."],
        ["stridor", "Stridor is musical and mainly inspiratory."],
      ],
    },
    diminished: {
      name: "Diminished",
      brief: "Same character, much quieter",
      source: {
        title: "Less sound reaching the chest wall",
        text: "Airflow is weak, or something is blocking the sound on its way out.",
        when: "Compare the same spot on the other side",
        label: ["Weak airflow or", "blocked sound"],
      },
      group: "Reduced",
      tone: "caution",
      recipe: { breath: "vesicular", level: 0.3 },
      rr: 18,
      ie: 1.6,
      sites: ["aRL", "aLL", "pRL", "pLL"],
      listen:
        "The normal rustle, but faint. Switch between this and vesicular without touching the volume.",
      facts: [
        ["Pitch", "As vesicular"],
        ["Timing", "As vesicular; expiration may be inaudible"],
        ["Best heard", "Compare left with right at the same level"],
      ],
      why: "Less air is moving, or something is sitting between the lung and your stethoscope.",
      causes: [
        "Shallow breathing, tiredness or sedation",
        "Hyperinflation in COPD",
        "Pleural effusion, haemothorax or pneumothorax",
        "Blocked bronchus; obesity",
      ],
      act: "One side: think pneumothorax, fluid, a blocked bronchus or a tube in too far. Both sides with distress: think tiring patient.",
      alike: [
        ["vesicular", "Same sound at normal loudness."],
        ["absent", "Absent means no airflow is heard at all."],
      ],
    },
    absent: {
      name: "Absent",
      brief: "Nothing heard · compare sides at once",
      source: {
        title: "No breath sound getting through",
        text: "Air, fluid or a blocked airway can silence one side of the chest.",
        when: "Silent in both phases",
        label: ["Left lung,", "as an example"],
      },
      group: "Reduced",
      tone: "critical",
      recipe: { breath: "vesicular", level: 0 },
      rr: 24,
      ie: 1.6,
      sites: ["aLU", "aLM", "aLL"],
      heart: 0.05,
      listen:
        "Silence where there should be breath sounds. You may hear only distant heart sounds. Confirm on the other side.",
      facts: [
        ["Pitch", "None"],
        ["Timing", "Chest moves, or should move, with no sound"],
        ["Best heard", "Compare sides at every level"],
      ],
      why: "No air is reaching that lung, or air or fluid in the pleural space blocks the sound.",
      causes: [
        "Pneumothorax or large haemothorax",
        "Massive effusion",
        "Complete bronchial obstruction",
        "Endotracheal tube in the opposite main bronchus",
        "Both sides: life-threatening asthma, or apnoea",
      ],
      act: "Treat as time-critical. Reassess airway and breathing now, look for tension pneumothorax, and check tube position if intubated.",
      alike: [["diminished", "Diminished still has a faint rustle."]],
    },
    wheezeMono: {
      name: "Wheeze, monophonic",
      brief: "One clear note · breathing out",
      source: {
        title: "One narrowed airway",
        text: "Listen for a single musical note that keeps almost the same pitch.",
        when: "Expiratory in this example",
        label: ["One narrowed", "bronchus"],
      },
      group: "Continuous",
      tone: "caution",
      recipe: { add: [clip("wheezeMono", 0.95)] },
      rr: NATURAL.wheezeMono.rr,
      ie: NATURAL.wheezeMono.ie,
      sites: ["aRM", "pRM"],
      listen:
        "One clear note that swells and fades through expiration at almost the same pitch. Breathing in has no note.",
      facts: [
        ["Pitch", "One note, 400 Hz or more; here near 450 Hz"],
        ["Duration", "Continuous, usually longer than 80–100 ms"],
        ["Timing", "Expiratory here; can be in both phases"],
        ["Best heard", "Over the affected airway"],
      ],
      why: "One airway is narrowed at one point, so there is one source and one note.",
      causes: [
        "Inhaled foreign body",
        "Tumour",
        "Mucus plug",
        "Bronchial stenosis",
      ],
      act: "Compare sides. In a child with sudden cough or choking, a one-sided wheeze is a foreign body until shown otherwise.",
      alike: [
        ["wheezePoly", "Several notes together: widespread narrowing."],
        ["wheezeInsp", "The note comes on breathing in."],
      ],
    },
    wheezeInsp: {
      name: "Wheeze, inspiratory",
      brief: "Musical note · breathing in",
      source: {
        title: "Narrowing heard on breathing in",
        text: "Listen for a musical note over the chest, then check the neck for stridor.",
        when: "Inspiratory in this example",
        label: ["Narrowed", "airways"],
      },
      group: "Continuous",
      tone: "caution",
      recipe: { add: [clip("wheezeInsp", 0.8)] },
      rr: NATURAL.wheezeInsp.rr,
      ie: NATURAL.wheezeInsp.ie,
      sites: ["aRU", "aLU", "aRM", "aLM"],
      listen:
        "A musical note on breathing in that rises slightly toward the end. Breathing out is only a soft rush of air.",
      facts: [
        ["Pitch", "Musical; here near 440 Hz"],
        ["Timing", "Inspiration only in this example"],
        [
          "Best heard",
          "Over the chest. If it is loudest over the neck, it is stridor",
        ],
      ],
      why: "Narrowed airways can also flutter as air is drawn in, usually when narrowing is more marked.",
      causes: [
        "Severe asthma, usually with expiratory wheeze as well",
        "COPD exacerbation",
        "A fixed narrowing of a large airway",
      ],
      act: "Listen over the neck first: stridor needs airway help, not only a bronchodilator. Wheeze in both phases suggests severe narrowing.",
      alike: [
        ["stridor", "Harsher and loudest over the neck."],
        ["wheezePoly", "Several notes, on breathing out."],
        ["squawk", "A squawk is one very short squeak."],
      ],
    },
    wheeze: {
      name: "Wheeze, low-pitched",
      brief: "One lower note · mostly breathing out",
      source: {
        title: "A narrowed airway vibrating",
        text: "Listen for one held musical note, lower than a typical wheeze.",
        when: "Mostly expiratory",
        label: ["A narrowed", "airway"],
      },
      group: "Continuous",
      tone: "caution",
      recipe: { add: [clip("wheeze", 0.8)] },
      rr: NATURAL.wheeze.rr,
      ie: NATURAL.wheeze.ie,
      sites: ["aRU", "aLU", "aRM", "aLM", "pRL", "pLL"],
      listen:
        "One steady musical note that starts with expiration and holds almost to its end. Breathing in is only a soft rush of air.",
      facts: [
        [
          "Pitch",
          "Lower-pitched comparison example (near 270 Hz), not the standard high-pitched wheeze; use monophonic wheeze for the canonical teaching example.",
        ],
        ["Duration", "Continuous, usually longer than 80–100 ms"],
        ["Timing", "Mostly expiratory; both phases when severe"],
        [
          "Best heard",
          "Both sides in asthma and COPD; one area if a single airway is blocked",
        ],
      ],
      why: "The walls of a narrowed airway flutter when it is close to shutting. One airway gives one note; many give several.",
      causes: [
        "One side only: inhaled foreign body, tumour or mucus plug",
        "Asthma",
        "COPD exacerbation",
        "Anaphylaxis",
        "Heart failure (“cardiac asthma”)",
        "Bronchiolitis in infants",
      ],
      act: "Loudness does not measure severity: a wheeze that fades while the patient tires is a warning. In a child who has choked, a one-sided wheeze is a foreign body until shown otherwise.",
      alike: [
        ["wheezeMono", "Also one note, but higher, at the textbook pitch."],
        ["wheezePoly", "Several notes at once: widespread narrowing."],
        [
          "rhonchi",
          "Rhonchi are low and snoring, and often shift with a cough.",
        ],
        ["stridor", "Stridor is mainly inspiratory and loudest over the neck."],
      ],
    },
    wheezePoly: {
      name: "Wheeze, polyphonic",
      brief: "Several notes together · breathing out",
      source: {
        title: "Many airways narrowed",
        text: "Listen for a chord: several notes that start and stop together.",
        when: "Expiratory in this example",
        label: ["Large central", "airways"],
      },
      group: "Continuous",
      tone: "caution",
      recipe: { add: [clip("wheezePoly", 0.95)] },
      rr: NATURAL.wheezePoly.rr,
      ie: NATURAL.wheezePoly.ie,
      sites: ["aRU", "aLU", "aRM", "aLM", "pRL", "pLL"],
      listen:
        "A chord: several musical notes sounding together all through a long expiration.",
      facts: [
        ["Pitch", "Several notes at once; here about 310, 450 and 700 Hz"],
        ["Timing", "Mostly expiratory; both phases when severe"],
        ["Best heard", "Across the whole chest"],
      ],
      why: "Breathing out squeezes the narrowed large central airways. Several vibrate at once, each with its own note.",
      causes: [
        "Asthma",
        "COPD exacerbation",
        "Anaphylaxis",
        "Bronchiolitis in infants",
      ],
      act: "Multiple notes on both sides suggest widespread airway narrowing. Assess the patient and treat suspected bronchospasm according to local protocol; monitor for exhaustion.",
      alike: [
        ["wheezeMono", "A single steady note: one airway."],
        ["wheezeInsp", "Heard on breathing in instead."],
        ["rhonchi", "Rhonchi are low and rough, and often shift with a cough."],
      ],
    },
    rhonchi: {
      name: "Rhonchi",
      brief: "Low, snoring rumble · may shift with a cough",
      source: {
        title: "Partly blocked larger airways",
        text: "Listen for a low, snoring sound that a cough may change.",
        when: "Either phase; both in this example",
        label: ["Larger airways,", "with secretions"],
      },
      group: "Continuous",
      tone: "caution",
      recipe: { add: [clip("rhonchi", 0.6)] },
      rr: NATURAL.rhonchi.rr,
      ie: NATURAL.rhonchi.ie,
      sites: ["aRU", "aLU", "pRM", "pLM"],
      listen:
        "A low, rough rumble, like snoring, through both phases, with a few bursts late in expiration.",
      facts: [
        [
          "Pitch",
          "Low. Textbook rhonchi are about 200 Hz or less; this example is rougher, spread over 110–440 Hz",
        ],
        ["Duration", "Continuous, longer than 250 ms"],
        ["Timing", "Both phases, often louder in expiration"],
        ["Best heard", "Over the large central airways"],
      ],
      why: "Secretions and narrowing in the large airways vibrate as air passes.",
      causes: ["Bronchitis", "COPD", "Retained secretions", "Bronchiectasis"],
      act: "Ask the patient to cough and listen again. Rhonchi that clear or move point to secretions; suction if they cannot clear them.",
      alike: [
        ["wheeze", "Wheeze is higher and musical."],
        ["coarse", "Coarse crackles are separate pops, not a held note."],
        ["rub", "A rub grates and does not change with coughing."],
      ],
    },
    stridor: {
      name: "Stridor",
      brief: "Harsh, high-pitched · loudest at the neck",
      source: {
        title: "Upper-airway narrowing",
        text: "Listen for a harsh, high-pitched sound, strongest over the neck.",
        when: "Often inspiratory; both phases in this example",
        label: ["Upper airway"],
      },
      group: "Continuous",
      tone: "critical",
      recipe: { add: [clip("stridor", 0.6)] },
      rr: NATURAL.stridor.rr,
      ie: NATURAL.stridor.ie,
      sites: ["trachea"],
      listen:
        "A loud, harsh note on breathing in, then a second, shorter one as breathing out begins. Often audible without a stethoscope.",
      facts: [
        ["Pitch", "High, loud and tonal"],
        [
          "Timing",
          "Classically inspiratory. In both phases, as here, suspect a fixed or severe narrowing",
        ],
        ["Best heard", "Over the neck, louder than over the chest"],
      ],
      why: "Breathing in lowers pressure inside the upper airway and pulls a narrowed segment further shut.",
      causes: [
        "Croup, epiglottitis",
        "Foreign body",
        "Anaphylaxis with laryngeal oedema",
        "Airway burn or trauma",
        "After extubation",
      ],
      act: "Emergency. Keep the patient calm and in the position they choose, give oxygen, avoid examining the throat, and call for advanced airway help early.",
      alike: [
        ["wheezeInsp", "Softer, and louder over the chest than the neck."],
        ["wheeze", "Wheeze is mainly expiratory and louder over the chest."],
        ["tracheal", "Normal tracheal sound is rushing air without a note."],
      ],
    },
    squawk: {
      name: "Squawk",
      brief: "One short squeak · late on breathing in",
      source: {
        title: "A small airway opening late",
        text: "Listen for one brief squeak near the end of breathing in.",
        when: "Late inspiration only",
        label: ["Small outer", "airways"],
      },
      group: "Continuous",
      tone: "caution",
      recipe: { add: [clip("squawk", 0.8)] },
      rr: NATURAL.squawk.rr,
      ie: NATURAL.squawk.ie,
      sites: ["pRL", "pLL"],
      listen:
        "A soft breath in, broken by one short squeak near its end. Breathing out is clear.",
      facts: [
        [
          "Pitch",
          "Short musical sound, 200–300 Hz; this simulated example is near 260 Hz",
        ],
        ["Duration", "Less than 200 ms"],
        ["Timing", "Late inspiration, often after crackles"],
      ],
      why: "The leading explanation is a small airway that stays closed, then opens late and vibrates briefly. The exact mechanism is not settled.",
      causes: [
        "Hypersensitivity pneumonitis",
        "Pneumonia",
        "Bronchiolitis obliterans",
        "Other interstitial lung disease",
      ],
      act: "Uncommon. In an unwell patient without known lung fibrosis, consider pneumonia.",
      alike: [
        ["wheezeInsp", "A wheeze lasts far longer."],
        ["fine", "Fine crackles have no musical note."],
      ],
    },
    fine: {
      name: "Fine crackles",
      brief: "Short, high, crisp clicks · late inspiration",
      source: {
        title: "Small airways snapping open",
        text: "Listen for a shower of tiny clicks, like opening Velcro.",
        when: "Mid to late inspiration",
        label: ["Small airways", "at the bases"],
      },
      group: "Discontinuous",
      tone: "caution",
      recipe: { add: [clip("fine", 1)] },
      rr: NATURAL.fine.rr,
      ie: NATURAL.fine.ie,
      sites: ["pRL", "pLL"],
      listen:
        "A shower of tiny, high, closely packed clicks near the end of inspiration, like opening Velcro. Expiration is clean.",
      facts: [
        [
          "Shape",
          "By definition: initial deflection 0.7 ms, two cycles in 5 ms",
        ],
        ["Pitch", "High and short"],
        ["Timing", "Mid to late inspiration, repeating each breath"],
        ["Best heard", "Lung bases, at the back"],
      ],
      why: "Small airways that closed during expiration pop open one after another as the lung fills.",
      causes: [
        "Pulmonary fibrosis",
        "Early heart failure",
        "Resolving pneumonia",
        "Atelectasis",
      ],
      act: "Fine crackles often persist after coughing. New basal crackles with breathlessness warrant prompt assessment for heart failure and other causes.",
      alike: [
        ["coarse", "Coarse crackles are lower, longer, fewer and earlier."],
        ["rub", "A rub is heard in both phases."],
      ],
    },
    coarse: {
      name: "Coarse crackles",
      brief: "Low, bubbling pops · fewer and longer",
      source: {
        title: "Larger airways, with secretions",
        text: "Listen for separate low pops, like water bubbling.",
        when: "Early inspiration; some on breathing out",
        label: ["Larger airways,", "with secretions"],
      },
      group: "Discontinuous",
      tone: "caution",
      recipe: { add: [clip("coarse", 0.7)] },
      rr: NATURAL.coarse.rr,
      ie: NATURAL.coarse.ie,
      sites: ["pRL", "pLL", "aRL", "aLL"],
      listen:
        "Fewer, louder, lower pops that start early in inspiration and carry into expiration, like water bubbling.",
      facts: [
        [
          "Shape",
          "By definition: initial deflection 1.5 ms, two cycles in 10 ms",
        ],
        ["Pitch", "Lower and longer than fine"],
        ["Timing", "Early to mid inspiration, some in expiration"],
        ["Best heard", "Over the affected area; can reach the mouth"],
      ],
      why: "Air bubbles through secretions, or larger airways open and close intermittently.",
      causes: [
        "Pulmonary oedema",
        "Pneumonia",
        "Bronchiectasis",
        "COPD",
        "Aspiration",
      ],
      act: "Ask for a cough and listen again. If the patient cannot clear secretions, suction and support oxygenation.",
      alike: [
        ["fine", "Fine crackles are shorter, higher and late."],
        ["rhonchi", "Rhonchi are a held rumble, not separate pops."],
      ],
    },
    rub: {
      name: "Pleural friction rub",
      brief: "Dry, leathery grating · in and out",
      source: {
        title: "Inflamed pleural surfaces rubbing",
        text: "Listen for a rough scrape over one small area.",
        when: "Both phases; it stops when the breath is held",
        label: ["Pleural surface"],
      },
      group: "Discontinuous",
      tone: "caution",
      recipe: { add: [clip("rub", 0.5)] },
      rr: NATURAL.rub.rr,
      ie: NATURAL.rub.ie,
      sites: ["aLL", "pLL"],
      listen:
        "A close, grating scrape in separate bursts as the chest moves in, then a similar run of bursts as it moves out.",
      facts: [
        ["Quality", "Non-musical, short explosive bursts"],
        [
          "Timing",
          "Both phases; the outward scrape usually mirrors the inward one",
        ],
        ["Best heard", "Small area, usually the lower side of the chest"],
      ],
      why: "Inflamed pleural surfaces catch and slip over each other instead of gliding.",
      causes: [
        "Pleurisy",
        "Pneumonia reaching the pleura",
        "Pulmonary embolism with infarction",
        "Early effusion",
      ],
      act: "It stops on breath-holding; a pericardial rub does not. With breathlessness or risk factors, consider pulmonary embolism.",
      alike: [
        ["coarse", "Crackles are separate pops, and may change after a cough."],
        ["rhonchi", "Rhonchi are a rumbling note rather than a scrape."],
      ],
    },
  };

  // ── PATIENTS ────────────────────────────────────────────────
  // `map` overrides the normal sound at a site; anything missing is normal.
  const each = (ids, make) => {
    const out = {};
    ids.split(" ").forEach((id) => (out[id] = make(id)));
    return out;
  };
  const LUNGS = "aRU aLU aRM aLM aRL aLL pRU pLU pRM pLM pRL pLL";
  const RIGHT = "aRU aRM aRL pRU pRM pRL";
  const LEFT = "aLU aLM aLL pLU pLM pLL";

  const PATIENTS = {
    normal: {
      name: "Healthy adult",
      tone: "normal",
      stem: "A 28-year-old at a pre-employment check. No symptoms.",
      rr: 14,
      ie: 1.6,
      map: {},
      findings: [
        "Tracheal and bronchial sounds in the midline, vesicular over the lungs",
        "Equal on both sides at every level",
      ],
      exam: "Resonant percussion, trachea central, equal chest rise.",
      act: "Learn this chest first. Every abnormal finding is a departure from it.",
      alike: ["silent", "pneumothorax", "fibrosis"],
    },
    asthma: {
      name: "Acute asthma",
      tone: "caution",
      stem: "A 22-year-old, breathless for two hours, speaking in short sentences.",
      rr: 26,
      ie: 2.8,
      map: each(LUNGS, () => ({
        breath: "vesicular",
        level: 0.3,
        exp: 0.6,
        aud: 1,
        add: [clip("wheezePoly", 0.9), clip("wheezeInsp", 0.4)],
      })),
      findings: [
        "Polyphonic wheeze over the whole chest, both sides",
        "Long expiration; wheeze also in inspiration",
      ],
      exam: "Accessory muscle use, hyperinflated chest, tachycardia.",
      act: "Oxygen if hypoxic and an inhaled bronchodilator by local protocol. Reassess often: exhaustion and falling air entry are danger signs.",
      alike: ["copd", "foreignBody", "oedema"],
    },
    silent: {
      name: "Life-threatening asthma, silent chest",
      tone: "critical",
      stem: "A known asthmatic, 31, now drowsy and unable to speak. The wheeze heard earlier has gone.",
      rr: 30,
      ie: 3,
      map: each(LUNGS, () => ({
        breath: "vesicular",
        level: 0.12,
        exp: 0.6,
        aud: 0.8,
        add: [Object.assign(clip("wheezePoly", 0.05), { quiet: true })],
      })),
      findings: [
        "Almost no air entry anywhere, on either side",
        "No useful wheeze: there is too little flow to make one",
      ],
      exam: "Drowsy, exhausted, poor chest movement, falling SpO₂.",
      act: "Peri-arrest. Call for senior help now, give maximal bronchodilator therapy by protocol and prepare to support ventilation.",
      alike: ["pneumothorax", "asthma", "copd"],
    },
    copd: {
      name: "COPD exacerbation",
      tone: "caution",
      stem: "A 68-year-old smoker with three days of worse breathlessness and more sputum.",
      rr: 24,
      ie: 3.2,
      map: Object.assign(
        each("aRU aLU pRM pLM", () => ({
          breath: "vesicular",
          level: 0.25,
          exp: 0.7,
          aud: 1,
          add: [clip("rhonchi", 0.4)],
        })),
        each("aRM aLM pRU pLU", () => ({
          breath: "vesicular",
          level: 0.25,
          exp: 0.7,
          aud: 1,
          add: [clip("wheeze", 0.45)],
        })),
        each("aRL aLL pRL pLL", () => ({
          breath: "vesicular",
          level: 0.35,
          exp: 0.7,
          aud: 1,
          add: [
            {
              type: "crackles",
              fine: false,
              amp: 0.3,
              zones: [["I", 0.04, 0.35, 4]],
            },
          ],
        })),
      ),
      findings: [
        "Quiet breath sounds with a long expiration throughout",
        "Rhonchi centrally, wheeze in the mid zones",
        "A few early inspiratory coarse crackles at the bases",
      ],
      exam: "Barrel chest, hyper-resonant percussion, pursed-lip breathing.",
      act: "Titrate oxygen to the target range in your protocol, give bronchodilators, and watch for drowsiness from CO₂ retention.",
      alike: ["asthma", "oedema", "pneumonia"],
    },
    pneumonia: {
      name: "Right lower lobe pneumonia",
      tone: "caution",
      stem: "A 54-year-old with fever, productive cough and right-sided chest pain.",
      rr: 26,
      ie: 1.6,
      map: {
        pRL: { breath: "bronchial", level: 0.95, add: [clip("coarse", 0.6)] },
        aRL: { breath: "vesicular", level: 0.45, add: [clip("coarse", 0.5)] },
        pRM: at("pRM", { add: [clip("coarse", 0.2)] }),
      },
      findings: [
        "Bronchial breathing and coarse crackles at the right base",
        "Left lung and right upper zone normal",
      ],
      exam: "Dull percussion and increased vocal resonance at the right base.",
      act: "Check for sepsis, give oxygen to target, and give early antibiotics where your protocol allows.",
      alike: ["effusion", "oedema", "fibrosis"],
    },
    oedema: {
      name: "Acute pulmonary oedema",
      tone: "critical",
      stem: "A 74-year-old woken at night by breathlessness, sitting bolt upright, BP 190/110.",
      rr: 30,
      ie: 1.7,
      map: Object.assign(
        each("aRL aLL pRL pLL", () => ({
          breath: "vesicular",
          level: 0.5,
          add: [clip("coarse", 0.65), clip("fine", 0.6)],
        })),
        each("aRM aLM pRM pLM", () => ({
          breath: "vesicular",
          level: 0.75,
          add: [clip("fine", 0.7)],
        })),
      ),
      findings: [
        "Crackles on both sides, worst at the bases",
        "They are less prominent toward the apices in this simulated case",
      ],
      exam: "Sweaty, raised JVP, pink frothy sputum, possibly a third heart sound.",
      act: "Sit upright, high-flow oxygen if hypoxic, early CPAP, and nitrates by protocol if blood pressure allows.",
      alike: ["fibrosis", "pneumonia", "copd"],
    },
    fibrosis: {
      name: "Pulmonary fibrosis",
      tone: "caution",
      stem: "A 70-year-old with a dry cough and slowly worsening breathlessness for over a year.",
      rr: 22,
      ie: 1.5,
      map: Object.assign(
        each("pRL pLL", (id) => at(id, { level: 0.6, add: [clip("fine", 1)] })),
        each("aRL aLL", (id) =>
          at(id, { level: 0.7, add: [clip("fine", 0.65)] }),
        ),
      ),
      findings: [
        "Fine “Velcro” crackles late in inspiration at both bases",
        "Expiration clean, no wheeze, uppers normal",
      ],
      exam: "Finger clubbing in many patients, SpO₂ falls on walking.",
      act: "Long-standing fine crackles and a progressive history suggest fibrosis, but acute deterioration still needs assessment for other causes. Ask for previous records.",
      alike: ["oedema", "pneumonia", "normal"],
    },
    pneumothorax: {
      name: "Left pneumothorax",
      tone: "critical",
      stem: "A tall 24-year-old with sudden left chest pain while running, now increasingly breathless.",
      rr: 30,
      ie: 1.5,
      map: Object.assign(
        each("aLU aLM aLL pLU pLL", () => ({
          breath: "vesicular",
          level: 0.03,
        })),
        { pLM: { breath: "vesicular", level: 0.12 } },
      ),
      findings: [
        "Breath sounds absent over the left lung",
        "Right side normal",
      ],
      exam: "Left side hyper-resonant with reduced movement.",
      act: "Suspected tension pneumothorax with severe respiratory compromise or haemodynamic instability is time-critical. Escalate immediately; decompression is for trained clinicians under local protocol. Do not rely on any single auscultation finding or wait for tracheal deviation.",
      alike: ["effusion", "mainstem", "foreignBody"],
    },
    effusion: {
      name: "Right pleural effusion",
      tone: "caution",
      stem: "A 66-year-old with known cancer, breathless for two weeks and heavy on the right.",
      rr: 24,
      ie: 1.6,
      map: {
        pRL: { breath: "vesicular", level: 0.03 },
        aRL: { breath: "vesicular", level: 0.05 },
        aRM: { breath: "vesicular", level: 0.35 },
        pRM: { breath: "bronchial", level: 0.7 },
      },
      findings: [
        "Absent breath sounds at the right base",
        "Bronchial breathing just above the fluid level",
      ],
      exam: "Stony-dull percussion and reduced vocal resonance over the fluid.",
      act: "Sit the patient up and give oxygen if hypoxic. After trauma, similar findings may suggest haemothorax; assess for shock and other causes.",
      alike: ["pneumothorax", "pneumonia", "mainstem"],
    },
    croup: {
      name: "Child with croup",
      tone: "critical",
      stem: "A 2-year-old with a barking cough since last night, now noisy on every breath in.",
      rr: 34,
      ie: 1.2,
      map: Object.assign(
        {
          trachea: { add: [clip("stridor", 0.7)] },
          manubrium: {
            breath: "bronchial",
            level: 0.7,
            add: [Object.assign(clip("stridor", 0.42), { muffle: 1200 })],
          },
        },
        each(LUNGS, (id) =>
          at(id, {
            level: 0.85,
            add: [Object.assign(clip("stridor", 0.15), { muffle: 700 })],
          }),
        ),
      ),
      findings: [
        "Stridor, longest and loudest on breathing in, strongest over the neck",
        "The same note, fainter, over all of the chest: it is transmitted",
      ],
      exam: "Barking cough, suprasternal recession, low-grade fever.",
      act: "Keep the child calm on a parent's lap and do not look in the throat. Steroid and nebulised adrenaline by protocol. A toxic, drooling child suggests epiglottitis.",
      alike: ["asthma", "foreignBody", "bronchiolitis"],
    },
    foreignBody: {
      name: "Inhaled foreign body, right bronchus",
      tone: "critical",
      stem: "A 3-year-old who choked while eating peanuts an hour ago and still coughs.",
      rr: 32,
      ie: 1.9,
      map: Object.assign(
        each(RIGHT, () => ({
          breath: "vesicular",
          level: 0.35,
          aud: 0.9,
          add: [Object.assign(clip("wheezeMono", 0.35), { muffle: 1500 })],
        })),
        {
          aRM: {
            breath: "vesicular",
            level: 0.4,
            aud: 0.9,
            add: [clip("wheezeMono", 0.7)],
          },
          pRM: {
            breath: "vesicular",
            level: 0.4,
            aud: 0.9,
            add: [clip("wheezeMono", 0.7)],
          },
        },
      ),
      findings: [
        "One fixed-pitch wheeze over the right lung only",
        "Reduced air entry on the right, left normal",
      ],
      exam: "Unequal chest movement; may look well between coughing bouts.",
      act: "If coughing well, encourage coughing and move to a centre with bronchoscopy. If the cough fails, start the choking sequence.",
      alike: ["asthma", "croup", "pneumothorax"],
    },
    bronchiolitis: {
      name: "Infant with bronchiolitis",
      tone: "caution",
      stem: "A 5-month-old with a cold for three days, now feeding poorly and breathing fast.",
      rr: 54,
      ie: 1.6,
      map: each(LUNGS, () => ({
        breath: "vesicular",
        level: 0.7,
        aud: 0.9,
        add: [clip("wheezePoly", 0.5), clip("fine", 0.7)],
      })),
      findings: [
        "Widespread fine crackles and wheeze on both sides",
        "Very fast rate: count it over a full minute",
      ],
      exam: "Nasal flaring, recession, head bobbing. Apnoea is a risk in young infants.",
      act: "Use minimal handling and assess oxygenation, hydration and work of breathing. Provide oxygen and feeding support according to paediatric protocol; consider gentle upper airway suction when secretions cause distress or feeding difficulty. Bronchodilators are not routinely recommended.",
      alike: ["asthma", "croup", "oedema"],
    },
    pleurisy: {
      name: "Pleurisy, left lower chest",
      tone: "caution",
      stem: "A 45-year-old with sharp left-sided pain on every deep breath, ten days after a long flight.",
      rr: 24,
      ie: 1.5,
      map: {
        aLL: { breath: "vesicular", level: 0.4, add: [clip("rub", 0.5)] },
        pLL: { breath: "vesicular", level: 0.5, add: [clip("rub", 0.3)] },
      },
      findings: [
        "Grating rub in both phases over a small area at the left base",
        "Elsewhere normal",
      ],
      exam: "Shallow breathing from pain. Check calves and heart rate.",
      act: "Recent long travel makes pulmonary embolism a priority. Give oxygen if hypoxic and transport for imaging.",
      alike: ["pneumonia", "pneumothorax", "effusion"],
    },
    mainstem: {
      name: "Tube in the right main bronchus",
      tone: "critical",
      stem: "An intubated adult being ventilated by bag. SpO₂ is drifting down after a stretcher transfer.",
      rr: 12,
      ie: 1.8,
      map: Object.assign(
        each(LEFT, () => ({ breath: "vesicular", level: 0.05 })),
        each("aRU aRM aRL pRU pRL", (id) => at(id, { level: 1.2 })),
        { pLM: { breath: "vesicular", level: 0.2 } },
      ),
      findings: [
        "Absent breath sounds over the whole left lung",
        "Loud, clear breath sounds on the right",
      ],
      exam: "Left chest barely rises. Waveform capnography is still present.",
      act: "Call for airway-capable help and reassess ventilation and tube depth. A trained clinician should correct suspected malposition according to protocol, then reassess bilateral chest movement and breath sounds, continuous waveform capnography, oxygenation and tube depth before securing it. Persistent asymmetry warrants assessment for other causes, including pneumothorax.",
      alike: ["pneumothorax", "effusion", "foreignBody"],
    },
  };

  const recipeAt = (patient, site) => PATIENTS[patient].map[site] || at(site);

  // How much of the heartbeat reaches each site (used when switched on).
  const HEART = {
    aLM: 0.16,
    aLL: 0.09,
    aLU: 0.09,
    manubrium: 0.09,
    aRU: 0.06,
    aRM: 0.05,
  };

  return {
    CLIPS,
    SITES,
    SOUNDS,
    PATIENTS,
    HEART,
    recipeAt,
    // Sounds that can be named without knowing where the stethoscope is.
    QUIZ_SOUNDS: [
      "vesicular",
      "bronchial",
      "wheezeMono",
      "wheezePoly",
      "wheezeInsp",
      "rhonchi",
      "stridor",
      "squawk",
      "fine",
      "coarse",
      "rub",
    ],
  };
})();

if (typeof module !== "undefined" && module.exports)
  module.exports = LUNG_LIBRARY;
