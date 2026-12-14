# JCIA patient-safety reviewer

Home → Courses & Exams → JCIA: Patient Safety; the same entry is available in the searchable Courses catalog. The reviewer requires a setting choice before showing any curriculum. Prehospital / EMS and In-Hospital have independent local completion states. No account, database, or patient data is used.

Each track starts with International Patient Safety Goals, then Infection Prevention Bundles, Accreditation & Standards, Incident Reporting, and Tracer Practice & Quiz. Hospital covers CAUTI, CLABSI, VAP/VAE, SSI and transmission precautions; transport focuses on existing devices, handover, and cleaning. VAE surveillance is not a clinical diagnosis and is not assigned in the field.

Each track has its own supplied infographic. The hospital illustration is set apart as an earlier numbering reference. The current 8th-edition hospital text treats falls under AOP.02.00. Medical transport falls and vehicle safety retain the transport edition's numbering. Examples are fictional and source organization procedures, mastheads, documents and contacts are not shipped. Public references are linked in each track. The artwork is illustrative and conveys no certification or endorsement. Obtain clinical or quality review before public release.

The supplied hospital bundles infographic is captioned as a study aid, with the VAP/VAE distinction and patient-specific applicability called out.

The new files and icon are explicitly added to the generated service-worker manifest. Regenerate using `python3 scripts/build_precache.py`.

Tests: `npx playwright test tests/jcia-reviewer.spec.js` covers mobile navigation, module order, track-specific reference material, local progress and offline reload.
