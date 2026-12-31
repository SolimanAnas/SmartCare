# Lung sounds simulator

The audio and generated signals are teaching examples, not a validated diagnostic system. All 14 WAV assets remain offline-cached. The standard monophonic wheeze meets the high-pitched teaching target; the deliberately lower-pitched comparison is excluded from the identification quiz. The short squawk example has been recalibrated to the cited 200–300 Hz teaching range. Use headphones and start at low volume.

Required sound files must finish loading successfully before a quiz can score an attempt. Learning mode allows unaffected examples if an asset fails, and unavailable recordings produce an explicit error rather than silent or substitute playback. Heart sounds can be switched off, including for the absent-breath-sound example.

## Page layout

The page has three modes, Sounds, Patients and Quiz. In Sounds the illustration leads: it shows where the chosen sound arises, and "Where to listen" swaps it for the chest with its listening sites. Patients are examined on the chest. The spectrogram, measurements and stethoscope controls are folded away until opened.

| File                                                              | Role                                                                                                 |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `pages/lung-engine.js`                                            | Builds the audio samples and the list of added-sound events                                          |
| `pages/lung-library.js`                                           | Sounds, patients and teaching text. `brief` and `source` hold the at-a-glance wording for each sound |
| `pages/lung-anatomy.js`                                           | The illustration, the overlay for each sound (`SCENES`) and their movement                           |
| `pages/lung-sounds.js`                                            | Playback, waveform, quiz and page state                                                              |
| `images/lung-sounds-lungs.webp`, `images/lung-sounds-airway.webp` | One shared illustration in two layers, so the lungs can move while the airway stays still            |

## Animation and waveform

- Lung volume, airflow and overlays are calculated from the position in the audio being played and the engine's own inspiration and expiration times. There is no separate animation clock.
- Crackles, wheezes, rubs and stridor light up at the times of the events the engine placed in the audio.
- Airway-wall flutter is drawn at 8 cycles a second. Real walls vibrate hundreds of times a second.
- The waveform plots the lowest and highest sample in each column. Quiet sounds stay small.
- With reduced motion, the source stays marked and nothing on the illustration moves. The playhead still follows the audio.
- The drawing is simplified. The side and exact spot shown for a sound are examples, not findings.

## Quiz

Before an answer, the page shows no source, listening sites, description, spectrogram or explanation. The waveform is available as an optional hint without markers. After a sound question, the illustration shows the source.

## Adding a sound

Add it to `SOUNDS` in `lung-library.js` with a `brief` and `source`, and add a scene under the same key in `lung-anatomy.js`. Run `python3 scripts/build_precache.py` after changing any page, sound or image.

## Screenshots

| Before                                                           | After                                                          |
| ---------------------------------------------------------------- | -------------------------------------------------------------- |
| ![Before, phone, light](lung-sounds/before-phone-light.webp)     | ![After, phone, light](lung-sounds/after-phone-light.webp)     |
| ![Before, phone, dark](lung-sounds/before-phone-dark.webp)       | ![After, phone, dark](lung-sounds/after-phone-dark.webp)       |
| ![Before, patient, dark](lung-sounds/before-patient-dark.webp)   | ![After, patient, dark](lung-sounds/after-patient-dark.webp)   |
| ![Before, desktop, light](lung-sounds/before-desktop-light.webp) | ![After, desktop, light](lung-sounds/after-desktop-light.webp) |

Clinical references:

- [Sarkar et al., Auscultation of the respiratory system (2015)](https://pmc.ncbi.nlm.nih.gov/articles/PMC4518345/)
- [MSD Manual, Evaluation of the Patient With Pulmonary Issues](https://www.msdmanuals.com/professional/pulmonary-disorders/approach-to-the-pulmonary-patient/evaluation-of-the-patient-with-pulmonary-issues)
- [Resuscitation Council UK, post-resuscitation care (2025)](https://www.resus.org.uk/professional-library/2025-resuscitation-guidelines/post-resuscitation-care-guidelines)
- [NICE NG9, bronchiolitis in children](https://www.nice.org.uk/guidance/ng9/chapter/recommendations)

Qualified clinical educator review of the text and illustrations, and listening validation, remain pending. Acoustic and playback tests do not establish clinical fidelity. Interpret clinical findings with the full patient assessment and local medical direction.
