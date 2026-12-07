# social/reels/audio — hudba a efekty ze souboru

Sdílená zvuková knihovna mluvených videí (ElevenLabs Music a Sound Effects). Soubory
jsou v gitu, render zůstává offline. Scénář na ně odkazuje poli `music` (podkres)
a `beats[].sfx` (efekt v čase). Hudba je mono MP3 96 kb/s, ať repo nebobtná.

| Soubor | Co to je | Prompt (ElevenLabs) |
|---|---|---|
| `music/hrava-pizzicato.mp3` | hravý podkres pro Kompíka a dialogy, 45 s, 108 BPM, bez zpěvu (ověřeno přepisem Scribe: prázdný) | „Instrumental background bed for a short animated explainer video. Playful and curious, light pizzicato strings, soft marimba and ukulele, gentle brushed percussion, 108 BPM, C major, steady and unobtrusive so a voiceover sits on top, no vocals, no big build-ups, loopable, 45 seconds.“ |
| `music/nocni-jazz.mp3` | noční podkres pro Florence (komentář, ironie), 45 s, 84 BPM, d moll, bez zpěvu (`eleven_music_v2_5`, `instrumental: true`; ověřeno přepisem Scribe: prázdný), 23. 11. 2026 | „Instrumental background bed for a short late-night commentary video. Nocturnal and intimate, soft muted jazz: brushed snare, warm upright bass, sparse Rhodes electric piano chords, a little vinyl warmth, 84 BPM, D minor, calm and slightly ironic, steady and unobtrusive so a spoken voice sits on top, no vocals, no singing, no humming, no big build-ups, loopable, 45 seconds.“ |
| `music/napjata-obrat.mp3` | napjatý podkres pro obrat a „Číslo, které klame“ (dialogy), 45 s, 96 BPM, a moll, bez zpěvu (`eleven_music_v2_5`, `instrumental: true`; ověřeno přepisem Scribe: prázdný), 30. 11. 2026 | „Instrumental background bed for a short explainer video with a plot twist. Tense and curious, understated suspense: plucked staccato cello ostinato, soft ticking hi-hat, low muted piano pulses, light pizzicato violins, subtle synth pad, 96 BPM, A minor, steady and unobtrusive so a spoken voice sits on top, no vocals, no singing, no humming, no choir, no big build-ups, no drops, loopable, 45 seconds.“ |
| `music/smirliva-dobra-zprava.mp3` | smířlivý podkres pro dobré zprávy a uklidnění („Dobrá zpráva“, Kompík má radost), 45 s, 92 BPM, F dur, bez zpěvu (`eleven_music_v2_5`, `instrumental: true`, `lyrics_type: instrumental`; ověřeno přepisem Scribe: prázdný), 7. 12. 2026 | „Instrumental background bed for a short explainer video with good news. Warm, reconciling and hopeful, gentle acoustic guitar fingerpicking, soft felt piano, light cello pad, subtle shaker, 92 BPM, F major, steady and unobtrusive so a spoken voice sits on top, no vocals, no singing, no humming, no choir, no big build-ups, no drops, loopable, 45 seconds.“ |
| `sfx/record-scratch.mp3` | „počkat!“ — skřípnutí desky při vstupu oponenta, 1 s | „Short comedic record scratch, vinyl needle scratch stopping the music abruptly, dry, close, one second“ |

Nový soubor = řádek v této tabulce (prompt, délka, k čemu je). Podkres vždy ověř
přepisem (Speech to Text): text musí vyjít prázdný, jinak je v něm zpěv.
