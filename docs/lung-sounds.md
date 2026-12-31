# Lung sounds simulator

The audio and generated signals are teaching examples, not a validated diagnostic system. All 14 WAV assets remain offline-cached. The standard monophonic wheeze meets the high-pitched teaching target; the deliberately lower-pitched comparison is excluded from the identification quiz. Use headphones and start at low volume.

Required sound files must finish loading successfully before a quiz can score an attempt. Learning mode allows unaffected examples if an asset fails, and unavailable recordings produce an explicit error rather than silent or substitute playback. Heart sounds can be switched off, including for the absent-breath-sound example.

## Simulated stridor, squawk and pleural rub

These three files are computed by `scripts/generate_lung_sounds.py` (needs numpy and scipy), not recorded from patients. The script prints the event times used in `CLIPS` in `pages/lung-library.js`. After changing a file, update those times and run `python3 scripts/build_precache.py`.

| Sound       | Built from                                                                                                         | Timing in the file                         |
| ----------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| Stridor     | Unstable note (main pitch about 450–650 Hz on inspiration) with harmonics, uneven wall closure and turbulent noise | Biphasic, inspiration dominant             |
| Squawk      | Five faint fine crackles, then one squeak around 260 Hz with a fast decay                                          | Late inspiration, 140 ms; expiration clear |
| Pleural rub | Six rough patches that catch and slip, crossed in one order on inspiration and the reverse on expiration           | Both phases, expiration quieter            |

Limitations:

- Sarkar et al. give a pitch and duration for squawk only. The pitch of the stridor and the texture of the rub are modelling choices.
- Each file is one breath, repeated. Real breaths vary from one to the next.
- At other breathing rates the audio is stretched in 40 ms pieces. Pitch is kept, but the squawk lengthens or shortens with the breath and very short rub and crackle details can blur or repeat.
- Transmission from the neck to the chest is a level change and a low-pass filter, not a model of the thorax.
- Headphones differ from a stethoscope, and small speakers lose the low frequencies.

Before and after previews are in `docs/lung-sounds-previews/`. All were made by the simulator's own engine at the same gain, without normalising.

Clinical references:

- [Sarkar et al., Auscultation of the respiratory system (2015)](https://pmc.ncbi.nlm.nih.gov/articles/PMC4518345/)
- [Resuscitation Council UK, post-resuscitation care (2025)](https://www.resus.org.uk/professional-library/2025-resuscitation-guidelines/post-resuscitation-care-guidelines)
- [NICE NG9, bronchiolitis in children](https://www.nice.org.uk/guidance/ng9/chapter/recommendations)

Qualified clinical educator review and listening validation remain pending. Acoustic and playback tests do not establish clinical fidelity. Interpret clinical findings with the full patient assessment and local medical direction.
