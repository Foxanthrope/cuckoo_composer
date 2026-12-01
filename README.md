# Cuckoo Composer

**A cuckoo clock that composes a new melody every hour. On the hour, your BUSY Bar plays that hour's tune on a music box, then the cuckoo calls the hour.**

<p align="center">
  <img src="screenshots/front-playing@8x.png" alt="Front: the melody's piano roll, lit note by note" width="576"><br>
  <img src="screenshots/back-playing@8x.png" alt="Back: 16:00 Now, Sleepy Island, G major Calm, the piano roll with the note playing in white" width="640">
</p>

Category: Clock & Time · Five languages · 38 sounds · No account, no internet needed

## At a glance

- 🕰️ **A cuckoo clock**: on the hour, a melody, then the cuckoo calls the hour (3 calls at 3 o'clock, 12 at noon). One cuckoo at half past if you want.
- 🎼 **A new melody every hour, never twice the same**: made from the day, the hour and the style, so it is the same on every BUSY Bar and can be found again.
- 🏷️ **Each one has a name**: a title ("Sleepy Island", "Quiet Harbor"), a key ("G major") and a piano roll that lights up note by note.
- ⏪ **Browse the hours**: the wheel goes back to yesterday's melodies and forward to tomorrow's.
- ⭐ **Keep the ones you love**: OK saves a melody, holding OK opens your saved ones, and the hourly chime can play them in turn.
- 🎨 **Four styles**: calm (pentatonic), happy (major), mysterious (minor), dreamy (lydian), or a surprise each hour.
- 🌙 **Quiet hours**: no chime at night.
- 🌍 **Five languages** (English, French, Spanish, German, Italian), titles included: *Île de velours*, *Stiller Hafen*, *Faro errante*...

## Why it works on a BUSY Bar

A clock that only shows the time is something every screen already does. The BUSY Bar sits on the desk all day and has a speaker: it can mark the hours the way a cuckoo clock does, with a small piece of music written for that hour. It is a gentle sign that an hour has gone by, and a reason to smile at it.

## The screens

| Screen | Front | Back |
| --- | --- | --- |
| **The clock.** The time, and a bell with the time of the next chime; on the back, this hour's melody. | ![Front: a cuckoo-clock house, 17:32, a bell and 18:00, the next chime](screenshots/front-hour@8x.png) | ![Back: 16:00 Now, Sleepy Island, G major Calm, its piano roll](screenshots/back-hour@8x.png) |
| **A melody playing.** The piano roll lights up note by note, on both displays. | ![Front: the piano roll, lit as it plays](screenshots/front-playing@8x.png) | ![Back: the note playing in white](screenshots/back-playing@8x.png) |
| **The cuckoo.** It calls the hour; a dot per call. | ![Front: the cuckoo, Cuckoo! 4/7](screenshots/front-cuckoo@8x.png) | ![Back: the cuckoo, Cuckoo!, a dot per call](screenshots/back-cuckoo@8x.png) |
| **Saved melodies.** Hold OK to open them; the star marks a saved one. | ![Front: the clock](screenshots/front-saved@8x.png) | ![Back: Saved 2/2, 13:00, Distant River, F lydian Dreamy, a star](screenshots/back-saved@8x.png) |

## How to use it

1. Start the app and leave it on: on the hour it plays that hour's melody, then the cuckoo counts the hour.
2. Turn the wheel to hear the melodies of the hours before and after; START plays the one shown.
3. Press OK to save a melody you like. Hold OK to open your saved melodies.

## Controls

- **START**: play the melody shown; again to stop.
- **Wheel**: the hours before and after (or your saved melodies).
- **OK**: save the melody shown, or remove it. **Hold OK**: open or close your saved melodies.
- **BACK**: stop the music; back to this hour; then quit.

## Settings

| Setting | |
| --- | --- |
| Language | English, French, Spanish, German, Italian. |
| Style of the melodies | A surprise each hour (default), calm, happy, mysterious or dreamy. |
| Chime | Every hour (default), every hour and one cuckoo at half past, or off. |
| The cuckoo calls the hour | On (default) or off. |
| Quiet hours | None, 22:00 to 7:00 (default), 21:00 to 8:00, 23:00 to 9:00, 20:00 to 8:00. |
| The hourly chime plays | A new melody each hour (default), or your saved melodies in turn. |
| Clock | 24-hour (default) or 12-hour. |

## The music

Each melody has four bars, A A' B A'': a phrase, its answer, a contrast, and the phrase again coming home to the tonic. It walks mostly by steps, sometimes leaps, prefers the notes of the chord on strong beats, and the first phrase ends on the fifth like a question. Keys are C, D, F or G; the rhythm comes from a set of one-bar patterns. All of it is integer arithmetic on a seed made from the day, the hour and the style (`src/music.ts`), so nothing needs storing to find a melody again.

## The sounds

38 sounds made for the app (`tools/make_sounds.py`): a music-box note for each pitch from C3 to C6 (a steel tine's partials, a quick pling and a soft ring) and the cuckoo's call (two wooden-flute notes falling a major third). Equal temperament, A4 = 440 Hz. The BUSY Bar plays one sound at a time, so a melody is one note after another, like a music box's comb.

## Privacy

Nothing leaves the bar: no internet, no account. Only your saved melodies are kept on the bar.

## Build

Made with the BUSY Bar Emulator and its official TypeScript template. Source in [`src/`](src): the app in `main.ts`, the composer in `music.ts`, the texts and titles in `texts.ts`, the pixel font for titles with accents in `pixfont.ts`, the sounds in `src/sounds/` (made by [`tools/make_sounds.py`](tools/make_sounds.py)); settings in [`src/appmeta/settings.json`](src/appmeta/settings.json).
