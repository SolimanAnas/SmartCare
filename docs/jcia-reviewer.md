# JCIA patient-safety reviewer

Home → Courses & Exams → JCIA: Patient Safety; the same entry is available in the searchable Courses catalog. The reviewer requires a setting choice before showing any curriculum. Prehospital / EMS and In-Hospital have independent local completion states. No account, database, or patient data is used.

Each track starts with International Patient Safety Goals, then Infection Prevention Bundles, Accreditation & Standards, Incident Reporting, and Tracer Practice & Quiz. Hospital covers CAUTI, CLABSI, VAP/VAE, SSI and transmission precautions; transport focuses on existing devices, handover, and cleaning. VAE surveillance is not a clinical diagnosis and is not assigned in the field.

Each track has its own supplied infographic. The hospital illustration is set apart as an earlier numbering reference. The current 8th-edition hospital text treats falls under AOP.02.00. Medical transport falls and vehicle safety retain the transport edition's numbering. Examples are fictional and source organization procedures, mastheads, documents and contacts are not shipped. Public references are linked in each track. The artwork is illustrative and conveys no certification or endorsement. Obtain clinical or quality review before public release.

The four hospital bundle headings use a single supplied sprite sheet: CAUTI top-left, CLABSI top-right, VAP/VAE bottom-left and SSI bottom-right. The supplied Hospital IPSG sprite illustrates goals 1–5; the falls icon appears under Assessment of Patients, outside IPSG. The EMS sheet separately illustrates goals 1–3 and 5–7; the non-applicable surgical goal has no illustration. Labels remain real text. The supplied hospital bundles infographic is captioned as a study aid, with the VAP/VAE distinction and patient-specific applicability called out.

Both tracks share the supplied governance sheet for the near-miss, adverse-event, sentinel-event, tracer, corrective/preventive action and staff-training lessons. Reporting deadlines and formal investigation thresholds follow local policy.

The new files and icon are explicitly added to the generated service-worker manifest. Regenerate using `python3 scripts/build_precache.py`.

Tests: `npx playwright test tests/jcia-reviewer.spec.js` covers mobile navigation, module order, track-specific reference material, local progress and offline reload.

The mobile layout uses larger responsive illustration cells and distinct lesson cards. Narrow-screen regression coverage verifies an 80 px minimum icon and no horizontal overflow.

## Downloadable handouts

Study posters are the first section after the setting choice. Tap an image to open it at full size, or use the visible Download link. Read Study notes for context and references. The Jump to lessons link goes straight to the unchanged curriculum and progress controls. The Prehospital IPSG poster is in the EMS track; the clearly labeled earlier-numbering Hospital IPSG poster, prevention overview and revised HAI study handout are in the Hospital track. The structured handoffs and high-alert medication posters appear in both galleries. The four original JPGs download at 1536 × 2048 without recompression; the revised HAI handout is scalable SVG. Handouts and previews are included in the offline manifest.

These handouts are independent study aids, not universal protocols. The revised HAI handout follows SHEA guidance against routine oral chlorhexidine for adult VAP prevention. The communication and medication handouts link to AHRQ and ISMP and note where approved local policies apply.

The reviewer uses SmartCare’s saved theme on entry: Dark, AMOLED, Light, Sepia, or Forest. The page, gallery, lesson cards, and controls follow that palette; original poster artwork and downloads are unchanged.
