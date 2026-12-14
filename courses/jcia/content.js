/* Original learning content. Private reference material is not shipped. */
window.JciaContent = (() => {
  const references = {
    ems: [
      "JCI Medical Transport Organization program",
      "https://www.jointcommission.org/en/accreditation/medical-transport-organizations",
    ],
    transport: [
      "JCI Medical Transport standards, 2nd edition (public sample)",
      "https://store.jointcommissioninternational.org/assets/3/7/JCI_Medical_Transport_2nd_Edition_Standards_Only.pdf",
    ],
    hospital: [
      "JCI Hospital standards, 8th edition (public sample)",
      "https://digitalassets.jointcommission.org/api/public/content/79e9f5d2cd444a1a9178ab3f9487889a?v=4d4ea7b7",
    ],
    hand: [
      "WHO hand hygiene guidance",
      "https://www.who.int/teams/integrated-health-services/infection-prevention-and-control/hand-hygiene",
    ],
    events: [
      "WHO incident reporting and learning guidance",
      "https://www.who.int/publications-detail-redirect/9789240010338",
    ],
    cauti: [
      "CDC urinary catheter infection prevention",
      "https://www.cdc.gov/infection-control/hcp/cauti/summary-of-recommendations.html",
    ],
    clabsi: [
      "CDC intravascular catheter infection prevention",
      "https://www.cdc.gov/infection-control/hcp/intravascular-catheter-related-infections/summary-recommendations.html",
    ],
    vae: [
      "CDC NHSN guidance on VAE vs VAP",
      "https://www.cdc.gov/nhsn/faqs/faq-vae.html",
    ],
    ventilator: [
      "SHEA/IDSA/APIC ventilator-associated infection prevention update",
      "https://doi.org/10.1017/ice.2022.88",
    ],
    ssi: [
      "CDC surgical site infection prevention",
      "https://www.cdc.gov/infection-control/hcp/surgical-site-infection/index.html",
    ],
  };
  const safety = [
    [
      "Five moments for hand hygiene",
      "Before patient contact; before a clean or aseptic task; after a risk of body-fluid exposure; after patient contact; and after touching patient surroundings. Gloves do not replace hand hygiene. Review the recommended technique, product use and exceptions through the WHO material and your approved infection-control policy.",
    ],
  ];
  const reporting = [
    [
      "Near miss · Hazard prevented",
      "A near miss is intercepted before reaching the patient. For example, a teammate catches a similar-looking vial before it is used. Make the situation safe and report the lesson through the approved pathway; absence of harm does not make the risk irrelevant.",
      "governance-near-miss",
    ],
    [
      "Adverse event · Harm linked to care",
      "An adverse event is unintended harm associated with care rather than the underlying illness. A no-harm incident reaches the patient without discernible harm. Address immediate safety, notify the right clinical or supervisory team, document objective facts and use the approved incident reporting channel and deadline. An incident report does not replace the clinical record or urgent escalation.",
      "governance-adverse",
    ],
    [
      "Sentinel event · Urgent escalation and review",
      "An unexpected event involving death, permanent harm, or severe harm may meet the applicable sentinel-event definition. Escalate suspected serious events promptly under local policy without waiting for a final classification. The authorized team determines whether a formal systems review or root-cause analysis is required.",
      "governance-sentinel",
    ],
    [
      "CAPA · Corrective and preventive actions",
      "Address the immediate hazard, then investigate contributing factors such as look-alike packaging or missing ownership at handover. Assign and track actions to correct the gap and prevent recurrence. Verify effectiveness with an agreed measure and share learning without identifying patients.",
      "governance-capa",
    ],
  ];
  const standards = [
    [
      "Tracer methodology · How accreditation is assessed",
      "A tracer follows care across settings and considers what staff explain, what reviewers observe and what authorized records show. Demonstrate how the process works instead of memorizing a policy number. Use the licensed manual and updates for formal accreditation decisions.",
      "governance-tracer",
    ],
    [
      "Staff training, orientation and competency",
      "Know how your service checks role-specific readiness: orientation, supervised practice, competency assessment and refresher training as indicated. Be able to show how staff find current procedures, report gaps and get support before taking on unfamiliar work.",
      "governance-training",
    ],
    [
      "Organization and improvement",
      "Know where to find approved policies and escalation routes. Be ready to explain infection prevention, equipment and facility safety, information management, governance and how a quality measure led to improvement.",
    ],
  ];
  const emsIpsg = [
    [
      "IPSG 1 · Patient identification",
      "Use two approved identifiers for routine care and transfer. Do not use a stretcher position or destination as identity. Follow the approved temporary-ID pathway for unknown or unresponsive patients, including children and newborns, and reconcile linked documents when information becomes available. Do not delay urgent care to obtain identity paperwork.",
      "ipsg-identity",
    ],
    [
      "IPSG 2 · Communication and handover",
      "For an authorized verbal or remote order, use the service’s read-back and documentation process. Structure shift, crew and receiving-facility handovers around identity, complaint or mechanism, relevant history, changes in assessment, interventions and pending actions. SAMPLE is an example of a history prompt, not a complete handover or a prescribed format. Confirm the recipient and next owner.",
      "ipsg-communication",
    ],
    [
      "IPSG 3 · High-alert medication safety",
      "Locate the service’s approved high-alert and look-alike/sound-alike references. Verify medication and strength instead of relying on packaging; use the required storage, checks, labeling and escalation processes. Know how to flag temperature exceptions, expired items, opened products and recalls.",
      "ipsg-medication",
    ],
    [
      "IPSG 4 · Surgery: not applicable to transport",
      "The surgical goal does not apply to medical transport in the cited edition. Use the service’s applicable policies for invasive procedures performed during transport and verify the transfer, identity and documentation when moving a surgical patient.",
    ],
    [
      "IPSG 5 · Infection prevention",
      "Apply hand hygiene and approved PPE, sharps, exposure and waste procedures. Clean reusable equipment and patient-contact surfaces between encounters using approved methods. Agree who marks equipment ready for reuse.",
      "ipsg-infection",
    ],
    ...safety,
    [
      "IPSG 6 · Falls and transfer safety",
      "Assess and reassess fall risk for the relevant patient population. Use service-approved mobility, securement, loading and staffing practices, and communicate risk and precautions at handover. Adult, pediatric and maternity tools may differ. Scores and age cutoffs depend on the tool and local policy.",
      "ipsg-falls",
    ],
    [
      "IPSG 7 · Vehicle and equipment safety",
      "Know how to confirm vehicle readiness, restraint and equipment securement, and crew roles before a transfer. Escalate a failed safety check and follow defect, fatigue and conditions policies. Apply the relevant procedures for ground, air or water rather than treating them as interchangeable.",
      "ipsg-vehicle",
    ],
  ];
  const hospitalIpsg = [
    [
      "IPSG 1 · Patient identification",
      "Use two identifiers approved by the hospital and match them to the encounter at the point of care. Do not use bed or room number. Learn your trauma registration, neonatal identification and discrepancy-reconciliation procedures.",
      "ipsg-identity",
    ],
    [
      "IPSG 2 · Critical results and handovers",
      "Know how critical results are escalated, received and acknowledged. At ED, ward, procedural or shift transfer, state what is pending, who owns it and when to escalate. Use the approved handover format and local read-back policy where applicable.",
      "ipsg-communication",
    ],
    [
      "IPSG 3 · Medication safety",
      "Distinguish high-alert medications, look-alike/sound-alike products and concentrated electrolytes. Check against approved controls, storage and independent checks where required. Reconcile prehospital medications and allergies before relying on the receiving record.",
      "ipsg-medication",
    ],
    [
      "IPSG 4 · Surgical and procedural safety",
      "Learn when pre-procedure verification, site marking, team time-out and sign-out apply. A conflicting patient, procedure or site record calls for reconciliation under the hospital’s process, not a box checked after the fact.",
      "ipsg-procedure",
    ],
    [
      "IPSG 5 · Infection prevention",
      "Use evidence-based hand hygiene and the hospital’s isolation, equipment and device-related precautions. Carry relevant infection precautions into transfers between departments.",
      "ipsg-infection",
    ],
    ...safety,
  ];
  const emsBundles = [
    [
      "Urinary catheter protection during transport",
      "Keep an existing drainage system closed and unobstructed, with the bag below bladder level and clear of the floor. Secure it for movement and communicate any break, leak, or handling concern at handover. Do not assume hospital removal protocols apply in the field.",
    ],
    [
      "Vascular line protection during transport",
      "Check that dressings and connections remain intact, minimize unnecessary handling, and follow approved aseptic practices when access is within your scope. Hand over line type, relevant access and any suspected contamination or dressing failure.",
    ],
    [
      "Ventilated transfer and respiratory precautions",
      "Protect the airway circuit during movement, avoid unnecessary disconnections, and follow approved respiratory precautions. Hand over relevant ventilator history, interruptions, and precautions. VAE is an inpatient surveillance definition, not an EMS diagnosis or field label.",
    ],
    [
      "Between-patient cleaning",
      "Separate clean and used equipment, follow the approved product and contact time, and confirm cleaning responsibility and readiness before reuse. Carry isolation information to the receiver and use the occupational exposure pathway if indicated.",
    ],
  ];
  const hospitalBundles = [
    [
      "CAUTI · Urinary catheter maintenance",
      "Use an indwelling catheter only for an appropriate indication. Learn the approved aseptic insertion process, closed drainage and unobstructed flow; review ongoing need and use the local removal protocol when no longer indicated.",
      "cauti",
    ],
    [
      "CLABSI · Central-line insertion and maintenance",
      "Review line necessity, hand hygiene and aseptic access. Use the approved insertion checklist, maximal sterile barriers when applicable, the locally approved antiseptic, and hub disinfection and dressing care. Escalate breaches and remove unnecessary lines through the clinical team.",
      "clabsi",
    ],
    [
      "VAP / VAE · Ventilator safety",
      "VAP refers to ventilator-associated pneumonia. VAE is a surveillance framework that can capture infectious and noninfectious deterioration; it is not interchangeable with VAP or a clinical diagnosis. Review the local prevention bundle, including oral care, appropriate head elevation and team review of sedation and ventilator liberation where clinically appropriate. Use age- and setting-specific protocols.",
      "ventilator",
    ],
    [
      "SSI · Surgical site infection prevention",
      "Review the facility’s perioperative checks for skin preparation, indicated antimicrobial prophylaxis, aseptic technique and wound care. Teach roles and monitoring; drug selection, timing and exceptions come from the approved procedure-specific policy.",
      "ssi",
    ],
    [
      "Transmission and cleaning bundles",
      "Apply standard and indicated transmission-based precautions, use approved cleaning products and contact times, and communicate precautions as the patient moves between teams. Confirm who owns shared equipment cleaning and when it can return to use.",
    ],
  ];
  const ems = {
    title: "Prehospital / EMS",
    description:
      "Apply patient safety to field assessment, transport and receiving-facility handover.",
    goals: emsIpsg,
    bundles: emsBundles,
    standards: [
      ...standards,
      [
        "Patient-centered care during transport",
        "Follow local processes for access and continuity, patient and family rights, consent and capacity, repeat assessment and changes in condition, and receiving-facility coordination. Know where to find policies for high-risk transport, non-conveyance, point-of-care testing and escalation.",
      ],
      [
        "Operational readiness and records",
        "Use approved equipment, vehicle, oxygen, hazard and infection-control checks. Know how to report defects and access competency records. Protect patient information in the electronic patient care report (ePCR), follow dispatch and ePCR downtime procedures, and reconcile records once systems return.",
      ],
    ],
    scenario:
      "Your crew arrives at the ED with a partly reconciled identity, a pending result and newly identified need for mobility assistance. The receiving nurse is called away mid-handover. Who now accepts care, and what still needs a named owner?",
    questions: [
      [
        "Which detail is insufficient as a patient identifier?",
        [
          "Stretcher position",
          "A locally approved identifier checked against the record",
          "A verified temporary identifier linked to the encounter",
        ],
        0,
        "Location can change and does not identify the patient.",
      ],
      [
        "The receiving nurse leaves before acknowledging a pending result. What closes the handover?",
        [
          "Leave the update with no named recipient",
          "Confirm acceptance and pending-result ownership with the designated receiver",
          "Assume the electronic record transfers responsibility",
        ],
        1,
        "Closed-loop handover makes the next owner explicit.",
      ],
      [
        "A high-alert ampoule looks like another drug. What is the safe response?",
        [
          "Select it by color",
          "Assume the bin confirms it",
          "Pause and verify using the service’s approved controls",
        ],
        2,
        "Packaging and storage position can both mislead.",
      ],
      [
        "What takes the place of hand hygiene?",
        [
          "Gloves when you are busy",
          "Nothing: use hand hygiene as indicated even when using gloves",
          "Cleaning the stretcher later",
        ],
        1,
        "Gloves and equipment cleaning do not replace hand hygiene.",
      ],
      [
        "A stretcher mount fails its check. What comes first?",
        [
          "Remove it from use and escalate for a verified alternative",
          "Use it if the journey is short",
          "Wait until the next crew’s check",
        ],
        0,
        "Use verified transport equipment before moving a patient.",
      ],
      [
        "What should a crew communicate about an existing central line?",
        [
          "Nothing unless it was inserted during transport",
          "Line type and any dressing or access concern",
          "An inpatient surveillance classification",
        ],
        1,
        "Handover preserves continuity without treating a field observation as a surveillance case.",
      ],
      [
        "An error is intercepted before reaching the patient. What is it?",
        ["A harmful incident", "Never reportable", "A near miss"],
        2,
        "A near miss can reveal a system weakness even without harm.",
      ],
    ],
    sources: ["ems", "transport", "hand", "events", "cauti", "clabsi", "vae"],
  };
  const hospital = {
    title: "In-Hospital",
    description:
      "Apply patient safety from ED arrival through ward, clinic and procedural transitions.",
    goals: hospitalIpsg,
    bundles: hospitalBundles,
    standards: [
      ...standards,
      [
        "Hospital standards beyond IPSG",
        "Use Assessment of Patients for assessment, reassessment and fall prevention. The public 8th-edition sample places hospital falls under AOP.02.00, not a sixth hospital IPSG. Apply the local mobility and reassessment plan at each transition.",
        "ipsg-falls",
      ],
      [
        "Continuity, rights and care systems",
        "Connect access and continuity, patient and family rights, medication management, procedural care, quality improvement and the safe use of information. Include interpreters and accessibility where appropriate, document decisions, and protect the patient’s record.",
      ],
    ],
    scenario:
      "A patient arrives from an ambulance with different names on two records, a pending result and new mobility needs. The first receiving nurse is diverted. How will your team reconcile the encounter and explicitly take ownership?",
    questions: [
      [
        "The printed label and wristband disagree before a non-urgent task. What should you do?",
        [
          "Use the label printed first",
          "Pause and reconcile through the approved process",
          "Use the bed number",
        ],
        1,
        "A discrepancy must be resolved before relying on the label.",
      ],
      [
        "A critical result is still pending at handover. What should be explicit?",
        [
          "Only the last observed vital signs",
          "The profession of the sending clinician",
          "The assigned follow-up owner and escalation plan",
        ],
        2,
        "A named owner and escalation route prevent missed results.",
      ],
      [
        "Are look-alike medicines always the same as high-alert medicines?",
        [
          "No; resemblance and potential severity are different risks",
          "Yes; the labels are interchangeable",
          "Only when stored in a locked cabinet",
        ],
        0,
        "Safeguards depend on the risk and the approved local policy.",
      ],
      [
        "The documented site differs from the planned site. What is appropriate?",
        [
          "Proceed if a box is checked",
          "Pause the affected non-emergency procedure and reconcile the discrepancy",
          "Correct the record after the procedure",
        ],
        1,
        "Verification is a team action before proceeding.",
      ],
      [
        "Where does fall prevention sit in the hospital 8th-edition sample?",
        [
          "Hospital IPSG 7",
          "AOP.02.00: Assessment of Patients",
          "Medication Management and Use",
        ],
        1,
        "Hospital falls are taught separately from the numbered IPSG list.",
      ],
      [
        "Are adult VAE surveillance and a clinical VAP diagnosis interchangeable?",
        ["Yes", "Only after ICU transfer", "No"],
        2,
        "VAE is a surveillance framework; it can capture infectious and noninfectious deterioration.",
      ],
      [
        "What helps a safety team learn from a near miss?",
        [
          "Publicly sharing the patient’s chart",
          "Recording blame instead of facts",
          "Reporting through the approved channel and examining contributing factors",
        ],
        2,
        "Objective reporting protects confidentiality and supports improvement.",
      ],
    ],
    sources: [
      "hospital",
      "hand",
      "events",
      "cauti",
      "clabsi",
      "vae",
      "ventilator",
      "ssi",
    ],
  };
  return { tracks: { ems, hospital }, references, reporting };
})();
