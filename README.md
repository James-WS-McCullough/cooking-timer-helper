# Sizzle

**Live app: https://james-ws-mccullough.github.io/cooking-timer-helper/**

Fast cooking timers with flip/stir alerts. Vue 3 + Vite, installable as a home-screen web app, works offline, no backend.

```sh
npm install
npm run dev      # http://localhost:5173, also exposed on your LAN
npm run check    # Biome lint + format check, type-checks, unit tests
npm run format   # apply Biome's fixes
npm run test:e2e # Playwright: the built app in headless Chrome, quiet unless something fails
npm run build    # type-check + production build into dist/
npm run icons    # regenerate PWA icons from public/icon.svg (settings in pwa-assets.config.ts)
```

## Deploying

Pushing to `main` runs `.github/workflows/deploy.yml`: `npm run check`, then the Playwright suite, then the build, then a publish to GitHub Pages at `https://<user>.github.io/<repo>/`. A failing test stops the deploy (its traces are attached to the run). One-time setup: in the repo's *Settings → Pages*, set **Source** to **GitHub Actions** (not "Deploy from a branch": that publishes the unbuilt source, which renders as a blank page).

An installed copy doesn't update silently: when a new version has been deployed, the next time the app is opened it shows **"A new version of Sizzle is ready · Reload"**. Reloading is safe mid-cook, because timers are saved and wall-clock based. A copy left open (a tablet on the counter) checks hourly.

## Testing

- **Unit tests** (Vitest, `src/**/*.test.ts`) cover the timer engine, Sync Finish maths, Pause all, food search and icons, name tidying, spoken-timer parsing, mic audio handling (resampling, end of speech, trimming), time history and saved-data migrations.
- **End-to-end tests** (Playwright, `e2e/`) drive the production build at phone size in the Chrome that's already installed, so there is no browser download: the wizard, search, presets, the bell, finishing and its sounds, remove confirmation, prepping, Sync Finish, Pause all, theme, the Christmas theme (snow and sounds) and QR, and the mic (with Chrome's pretend microphone and a stand-in for the speech worker, so no model is downloaded). They're headless and print dots; add `-- --ui` to watch, or `E2E_VERBOSE=1` for console output. Kitchen time is fast-forwarded with Playwright's clock (`e2e/helpers.ts`).
- **Biome** lints and formats everything (`biome.json`); `.vscode/` points the editor at it for format-on-save.

## On a phone

Serve `dist/` over **HTTPS** (any static host), open it, then *Share → Add to Home Screen*.
HTTPS is required for offline support and for keeping the screen awake; plain `http://` over LAN is fine for a quick look but won't have either.

- Sound unlocks on your first tap (the New timer beep does it). If the app is reopened with timers already running, a red banner asks for one tap. iOS won't let a web page both play over music and ignore the silent switch, so Settings has **Alarms over music**: off (the default), alarms cut in a moment before they're due and always sound; on, your music keeps playing and alarms mix over it, but the silent switch silences them too.
- The screen stays on while anything is counting down. A home-screen web app cannot make sound once the phone is locked or the app is in the background, so leave it open on the counter.
- Timers are timestamp-based and saved on the device: closing, reloading or sleeping never loses time.

## Settings while cooking

On the empty start screen, Sizzle's voice, the theme toggle and the QR code are loose buttons in the corners. Once timers are running they move behind a small sliders icon at the top right, in a slim strip that scrolls with the list (so it never sits on a card's bell or ✕). It opens a short sheet with the same three things.

## Light and dark

Sizzle follows the device's light/dark setting until the toggle on the start screen (next to the QR button) is used; after that the choice sticks on that device. The theme is a `data-theme` attribute on `<html>`, set before first paint by a small script in `index.html` and kept current by `src/lib/theme.ts`; the light palette is the `[data-theme='light']` block in `src/style.css`.

### Christmas theme

From Christmas Eve to Boxing Day (24–26 December, by the device's date; it starts at midnight even mid-cook) gentle snow drifts behind everything in either theme and the sounds become their Christmas versions (each keeps its meaning). It's decoration only: no state colour changes, and it sits beneath the cards so it never covers a button. Under reduced motion there's no snow. On those days the Settings sheet has a "Christmas theme" switch for the snow and the sounds together; turning it off lasts for the rest of that Christmas and it's all back the next year. The dates are `src/lib/christmas.ts` (pure, tested), the state `src/lib/festive.ts`, the flakes `src/components/ChristmasSnow.vue` (CSS only), the sounds `public/christmas/` (chosen in `src/lib/audio.ts`).

## Making a timer, and alerts

A timer takes three taps: *New timer* → a name (chip, search, or skip) → a time. The time screen is grouped so it can be read at a glance: the times last used for that name (remembered on the device, up to three), every minute from 1 to 10, then a row of longer cooks, with **Other time** for anything else: a built-in keypad that fills minutes, then hours (1, 2, 5 reads 1m, 12m, 1h25m; **+s** adds seconds when a time needs them), so the system keyboard never covers the screen. With a real keyboard, just type the time and press Enter. Mid-way alerts are not part of that: tap the **bell** on a timer's card to add, change or remove them. The first is quick to set; after that the bell shows a list of them, with *Add alert* underneath, so a timer can have as many as it needs (halfway, every N minutes, or once at a set time from the start or the end, like taking the meat out to rest 10 minutes from the end; Flip/Stir/Check/Baste, or the pencil for your own words, which Sizzle reads out exactly as written; optionally holding the clock until confirmed). The bell works on running and prepped timers, only future alert times fire, and the editor can save the result as a preset.

Searching is built for a keyboard being up: the sheet tracks the *visible* viewport, the header folds into the search row, and the typed text is offered as a **Use "…"** row instead of a footer button. When the visible area is short (under 520px, e.g. a landscape tablet or phone with the keyboard open) the sheet goes edge to edge and results flow in columns.

## Prepping

*Prep a timer* (start screen, or *Prep* in the dock) runs the same wizard but leaves the timer waiting in the list with a Start button, so a whole meal can be set up before anything goes on the heat. Prepped timers and the prep wizard use the lemon `--prep` colours; they queue below everything that's already cooking and survive a reload.

## Sync Finish

With two or more prepped timers, a violet *Sync Finish* button appears above *New timer*. It explains the plan and, on *Sync Up & Start!*, starts the longest timer straight away and gives each of the others a pre-timer (longest time minus its own), so everything finishes together. When a pre-timer runs out the card turns solid violet ("Start Chicken") and joins the shared 15-second reminder until *Start* is pressed, which begins its real timer; a waiting card can also be started early with *Start now*. The sheet also says when that will be ("All ready at about 18:42"). The maths lives in `syncPlan` / `syncFinish` in `src/lib/timer.ts`.

Sync Finish doesn't re-plan itself if the kitchen falls behind. Instead, once two or more things are counting, a **Pause all** button floats above the dock: it stops every running timer and every pre-timer together, and **Resume all** restarts exactly those (a timer paused by hand stays paused), so a synced meal simply shifts as one block.

## Sounds

The four files in `public/` can be swapped for any mp3 with the same name.

| File | Plays |
| --- | --- |
| `Beep.mp3` | New timer / Prep buttons; pausing or un-pausing a timer; a timer being prepped |
| `Timer Start.mp3` | A timer starts counting (end of the wizard, a preset, Start on a prepped timer, adding time to a finished timer), and pressing Done on any pending card |
| `Timer Complete.mp3` | Once, when a timer finishes |
| `Notify.mp3` | When a flip alert appears or a synced dish is due to go on, then every 15 s while anything is waiting on you (one shared reminder, however many cards) |

At Christmas (see below) the same four play from `public/christmas/` instead: a soft glockenspiel hit, a rising glockenspiel sparkle, "We wish you a merry Christmas" ending on a high twinkle, and two handbell strokes. They're synthesised from scratch by `scripts/christmas-sounds.py` (numpy + ffmpeg; the header says what was chosen and why), so change that and rerun it rather than editing the mp3s.

Pending cards shimmer each time `Notify` or `Timer Complete` plays.

## Icons

Food icons are [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) (flat style, MIT © Microsoft), pulled in through `unplugin-icons` so only the ones imported in `src/components/foodIconSet.ts` ship, as a chunk of their own that loads after the first screen is up.

- `src/data/foods.ts` is the searchable list in the wizard: `[name, icon, extra search words?]`, British names first with other spellings as extra words. Add a line to add a food.
- `src/lib/foodIcons.ts` decides which icon a timer name gets: the list's icon if the name is in it, otherwise keyword rules so typed names work too ("Wedges" → potato).
- Using an icon that `FoodIcon.vue` doesn't import yet is a type error at build time; add the import and the map entry there.

## Layout

- `src/lib/timer.ts` – pure timer engine (alerts, holding, attention events); `timer.test.ts` covers it
- `src/lib/audio.ts` – sound effects via Web Audio, mobile audio unlock
- `src/lib/wakeLock.ts` – screen wake lock
- `src/store.ts` – reactive state, 250 ms tick, actions
- `src/lib/storage.ts` – what's saved on the device, versioned, with migrations (never drops a cook's presets)
- `src/lib/history.ts`, `src/lib/theme.ts` – last-used times per name; light/dark
- `src/data/foods.ts` – the searchable food list
- `src/lib/foodIcons.ts`, `src/lib/foodSearch.ts` – name → icon matching and list search, both with tests
- `src/components/` – `TimerCard.vue` (one timer, in any state); `NewTimerSheet.vue` (the name → time wizard) and `AlertSheet.vue` (the bell's alert editor), both built from `sheet/` (`SheetShell.vue` is the shared bottom sheet, one component per step, shared styles in `sheet.css`); `SyncSheet.vue`; `QrSheet.vue` and `ListenSheet.vue` (the mic; both loaded on demand); `UpdateToast.vue`; `FoodIcon.vue`; `SizzleLogo.vue`

## Accessibility

Every sheet and confirm is a real dialog: focus moves into it, Tab stays inside, the page behind is inert, Escape closes the topmost one and focus returns to what opened it (`src/lib/dialog.ts`). A screen reader hears what matters (a dish is ready, a flip is due, sound came on, everything paused) through a live region fed by the store (`src/lib/announce.ts`), separately from Sizzle's voice; the countdowns themselves are never read. Each card's buttons name their dish. Focus rings hold up on the coloured cards; text on red meets contrast in both themes; reduced motion stops every animation including the reminder glow.

## Sizzle's voice

Sizzle is also a character: a small round robot in a chef's hat, bottom-left of the start screen. She's the on/off switch for spoken announcements. Off, she's grey and dim; the first tap introduces her ("I am Sizzle, and I can announce what timers are going off") and says what enabling costs; after that she's a plain toggle, remembered on the device.

- **What she says:** she has a pool of lines for each situation and picks one at random, never the same twice running (`src/lib/voice/lines.ts`; about 120 lines). A timer starting: "Okay, 6 minutes to cook your potatoes!" or "Give those potatoes 6 minutes." Finishing: "Ding! The potatoes are ready." or "That's the rice done." A flip: "Go on, flip the potatoes." A Sync Finish dish due: "The chicken is up. Start it now." Roughly once a minute while things wait: "The rice is waiting patiently." The first time she's switched on she introduces herself properly ("Hello. I'm Sizzle."); after that it's "Ready to cook?" and the like. The lines are templates: `phrases.ts` makes the grammar agree with the name (is/are, it/them, that/those), lower-cases ordinary names, speaks times naturally ("1 hour 5 minutes"), treats names that are tasks ("Boil water: done.") or drinks (never "cook your tea") differently, and is unit-tested against every line. She speaks after the matching sound effect rather than over it, one sentence at a time. Lines that need the cook ("it's ready / flip it / start it") are always said and go first; optional chat (a timer starting, "synced", the waiting nudge) is only said if she has been quiet for 20 seconds, so adding five timers in a row gets one remark rather than five (`src/lib/voice/chatter.ts`). While she talks over the timer list, her face and the words appear at the top of the screen.
- **Her voice** is [Piper](https://github.com/rhasspy/piper)'s *Alba* (`en_GB-alba-medium`), synthesised **in the browser**, three semitones up and otherwise left as calm as she is. The pitch shift is WSOLA time-stretching plus resampling (`src/lib/voice/wsola.ts`, unit-tested), rendered once per phrase rather than live, so it has no flutter and costs nothing while playing. Lines are synthesised ahead of time (when a timer is created) so announcements are instant.
- **Her face** (`src/components/RobotFace.vue`): the mouth is a row of segments that light from the centre outwards with her voice, coming on at once and fading over a third of a second; her eyes look around, settle on you when she speaks, blink and breathe a slow glow. All of it stops under reduced motion except the mouth.
- **What enabling downloads (once, about 95 MB):** Alba's model (63 MB, from Hugging Face, kept in the browser's private storage) and the runtime (ONNX Runtime + the eSpeak NG phonemiser, 33 MB). The runtime is **hosted by Sizzle itself** at `/voice/`: `vite.config.ts` serves it from `node_modules` in dev and copies it into `dist/voice/` at build, so it's version-pinned by the lockfile, never committed, and cached by the service worker on first use. Nothing voice-related loads until she's turned on.
- `npm run lab` opens a dev-only playground (`lab/voice/`) for the voice and face: type anything, change pitch and speed while she loops.

## Recipes: steps that follow one another

The list-plus button on a card (beside the bell) adds the next step of a recipe: **an instruction** ("Move the veg to a bowl and cover") or **a timer** (the next thing to cook). Once a chain has two steps, that button shows the chain as a graph instead: tap a step to change it, add a step after it or remove it, or add to the end. Steps go on the end of that card's chain, and nothing else appears until it's their turn: when a timer finishes and you press Done, the next step takes its place on screen. An instruction is a card with the words and one Done; a timer step arrives ready, and starts when you press Start, like any prepped timer. Sizzle reads instructions aloud if her voice is on. A chain isn't Sync Finish material (the recipe decides when each thing goes on), and ✕ on any of its cards removes the whole chain.

Nothing asks you to save a chain as a recipe while you're cooking: recipes are built on purpose. They have their own button on the start screen (and a row in Settings while timers run): a list to scroll, and **+ New recipe** to build one from scratch, servings and ingredients first. **Import a recipe** (on the Recipes page) copies a prompt to give to an AI along with any recipe (text, a link, a photo); paste its reply into the box and it's a recipe, with ingredients, servings and steps. The prompt documents a plain JSON shape (`src/lib/recipeImport.ts`: steps in order, `after` only where a step isn't simply next, minutes not milliseconds); parsing never throws and says what's wrong and where, and tolerates code fences and chatter around the JSON. The mic starts one by name ("prep the stir fry"). Neither timer path is touched.

**The recipe pages** (tap a recipe in the list) replace the timer list rather than floating over it, since a recipe is a document, not a decision: one page for how many it serves (a stepper, which scales the amounts) and the ingredients, with one Prep button; and a Steps page with the graph and room to work on it. Ingredients come from the list (+ Add an ingredient) or from the instructions: write `Add [Diced chicken]` and "Diced chicken" joins the list, tap it to say how much; when writing an instruction the recipe's ingredients are chips, one tap to name one; the instruction card then reads "Add **300 g diced chicken**", scaled to the servings chosen. The graph shows what waits for what. Tapping a step offers to add a step after it (a branch, when it already has one) or remove it; "+ Next step" on a card adds after *everything* currently at the end, which is how two branches join. When a fork's steps come up together they are all simply ready to start, each when it suits the cook (the engine can line branches up to finish together, `forkDelays`, but the app doesn't). Engine: `src/lib/recipe.ts` (steps, runs, layout, fork delays), `src/lib/ingredients.ts` (brackets, scaling, "1½ tbsp"); both pure and tested.

## More or less time

Each running card has **−30s** and **+30s**; tap either as often as needed. With 30 seconds or less left, −30s becomes **Skip** and finishes the timer now, with the usual finish: in a recipe, Done then brings up the next step, so a step can be cut short or skipped.

## A flip that holds the clock

An alert set to hold the timer (the oven default) fires, the card turns amber and the reminder sounds every 15 seconds. **Done** means "I've seen it": the reminders stop and the clock stays held, with the card outlined in amber and one button, **Continue**, to start it counting again when the flip is actually done. An alert that doesn't hold the clock is a single Done.

## Watching while you cook

Settings → **Watch while you cook** (a corner button on the start screen) takes a YouTube or Twitch link and plays it inside Sizzle: and it stays put on every screen, recipe pages included, so it never stops when you switch: on a phone it's a band in the lower third, just above the New timer buttons, with the cards scrolling above it; on a wide screen it sits in the lower-left corner with everything else beside it. Nothing is drawn over the picture, except a full-screen sheet like the food search on a phone. Because the video is Sizzle's own audio, the alarms play over it whichever way the alarms setting is set. `src/lib/watch.ts` (pure, tested) reads the links people paste (youtu.be, shorts, live, channels; twitch.tv channels and videos) and builds the embed, starting at the link's timestamp (`t=354`, `1m30s`, `1h2m3s`). YouTube uses its ordinary player rather than the no-cookie one, so where the browser shares the site's login with embeds (Chrome on a PC; not Safari or any iOS browser, which block it) your own account and Premium apply; sign in on youtube.com or twitch.tv in the same browser. Twitch is told the embedding site, as it requires. The last link is remembered and offered back; nothing autoplays. Videos whose owners have disabled embedding show YouTube's own "unavailable" notice, and nothing can be done about those.

## Saying a timer

The round mic button beside New timer (start screen and dock) makes a timer from speech: "rice, 10 minutes", "turkey, two hours thirty", "prepare the lamb, an hour and a half".

- **The rule** (`src/lib/spoken.ts`, pure; tested against real transcripts and a 240-sentence corpus of the ways people ask, `spoken.corpus.ts`, from "rice 10" to "Hey Sizzle, can you set me a timer for the roast chicken for about an hour and twenty minutes, thanks"; the sentence round the food, "in the oven" and the like are dropped): a number is minutes unless hours (or seconds) are said; "prep" or "prepare" anywhere makes it a prepped timer, otherwise it starts; the remaining words are the name, snapped to the food list only when they clearly are one of its entries (exact, singular/plural, one letter out: "rise" → Rice, or sounding like one: "chicken ties" → Chicken thighs), or sounding like one: "chicken ties" → Chicken thighs), otherwise kept as the cook's own name.
- **Nothing is started unseen.** The sheet shows what it understood ("Rice · 10:00", and the words it heard) with one big Start; a wrong guess costs a tap on Try again. A name with no time carries on in the wizard at "How long?"; nothing usable says so.
- **The speech model** is [Whisper](https://github.com/openai/whisper) base.en (MIT; the most accurate of five measured, see `src/lib/listen/models.ts`), run **on the device** by [transformers.js](https://github.com/huggingface/transformers.js) in a web worker: what the cook says never leaves the phone. `src/lib/listen/`: `recorder.ts` (mic → 16 kHz through an AudioWorklet; on iOS the audio session switches to play-and-record only while recording), `capture.ts` (resampling, end-of-speech detection that measures the room first, and trimming to the voice, all pure and tested), `models.ts` (which model, and the measurements behind it), `transcriber.worker.ts` + `transcriber.ts` (running it), `index.ts` (state).
- **What first use downloads (once, about 90 MB):** the model (77 MB, from Hugging Face, kept in the browser's cache) and its ONNX runtime (14 MB), hosted by Sizzle at `/listen/` the same way as the voice's. The mic says so before fetching anything, and nothing of it loads until then.

## Licence and credits

Sizzle — cooking timers with flip alerts, prepping and Sync Finish.
Copyright © 2026 James McCullough

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. It is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See [LICENSE](LICENSE) for the full text.

In short: use it, change it, share it, sell it; if you distribute your version, it has to be open under the same terms.

### Why GPL

Sizzle's robot voice turns text into phonemes with **[eSpeak NG](https://github.com/espeak-ng/espeak-ng)**, which is GPL-3.0-or-later. Shipping that inside the app makes the app a combined work, so the whole project is GPL. The pieces, and where their source lives:

| Component | Licence | Source |
| --- | --- | --- |
| eSpeak NG (phonemiser, compiled to WebAssembly; served from `/voice/piper_phonemize.*`) | GPL-3.0-or-later | https://github.com/espeak-ng/espeak-ng |
| piper-phonemize (wraps eSpeak NG for Piper) | MIT | https://github.com/rhasspy/piper-phonemize |
| WebAssembly build of the two above (`@diffusionstudio/piper-wasm@1.0.0`, the exact files shipped) | as above | https://www.npmjs.com/package/@diffusionstudio/piper-wasm/v/1.0.0 |
| Piper browser runtime (`@mintplex-labs/piper-tts-web`) | MIT | https://github.com/Mintplex-Labs/piper-tts-web |
| ONNX Runtime Web | MIT | https://github.com/microsoft/onnxruntime |
| transformers.js (runs the mic's speech model) | Apache-2.0 | https://github.com/huggingface/transformers.js |

### Not covered by the GPL, and used under their own terms

- **Alba**, the voice itself, is a Piper model trained on the University of Edinburgh CSTR *Alba* dataset: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit: CSTR, University of Edinburgh; model by the Piper project.
- **Whisper base.en**, the mic's speech-to-text model (downloaded on first use, not shipped in the repo): MIT, by OpenAI; ONNX conversion by Xenova / the transformers.js project.
- **Christmas sounds** (`public/christmas/*.mp3`) are this project's own, synthesised by `scripts/christmas-sounds.py` (no samples; the tune is the traditional, public-domain "We wish you a merry Christmas"), and are GPL-3.0-or-later like the rest.
- **Sound effects** (`public/*.mp3`, not `public/christmas/`) are from [ZapSplat](https://www.zapsplat.com), used under the project owner's paid ZapSplat account. That licence is personal to the account holder: the files are *not* GPL-licensed and may not be reused or redistributed from here. If you reuse this project, replace them with sounds you have the rights to (any four mp3s with the same names work).
- **Food icons** are [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) © Microsoft, MIT (GPL-compatible).
