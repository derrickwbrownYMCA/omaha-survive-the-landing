# Soldier visual checks

## Landing and campaign regressions

After `npm ci --prefix tests`, run the following commands from the repo root. These checks use the local checkout and the locked Three.js package when `GAME_URL` is unset. Set `CHROMIUM` to a system Chromium executable or use Playwright's Chromium.

- `node --test tests/preview-assets.test.mjs` checks both import maps under a project subpath and compares the shipped engine, add-ons and license to the locked Three.js package.
- `node tests/landing-browser.mjs` blocks the CDN and checks a missing local engine, a delayed or missing squad model, a retry after an invalid download, the simplified quick start, unavailable graphics, blocked storage, keyboard focus and touch targets.
- `node tests/opening-browser.mjs` checks both reply windows, beach entry, a staged victory, Level 0 movement and resume, the tower encounter, and the Chapter 1 handoff. Set `OUTPUT` to save desktop and portrait screenshots. Set `GAME_URL` to the served game root (for example `http://127.0.0.1:4173/`) to check the actual HTTP responses without the checkout fixture. Requests to other origins fail the check. For a standalone HTML build, set `REVIEW_COPY` to the file path and leave `GAME_URL` unset.
- `node tests/campaign-handoff.mjs` stages an assist and the final encounter, then follows Continue Inland and verifies the checkpoint.
- `node tests/squad-loading-browser.mjs` delays and fails the model request at the tower, verifies a retry with the same checkpoint, then changes scenes during a delayed download.
- `node tests/campaign-browser.mjs` exercises Level 0 and all four chapters, including a delayed chapter transition, the Field Book and checkpoint recovery. After navigation it waits for the selected chapter’s animated squad and position, or the field sketch in the WebGL-disabled test.
- `node tests/bluff-browser.mjs` checks the Level 0 ascent, blanket choice, nearby check-in, checkpoint reload, overlook, signal and village handoff with keyboard and touch. The touch run uses reduced motion. Set `REVIEW_COPY` to test a standalone review build.

## Inland comparison frames

Run `OUTPUT=/tmp/normandy node tests/normandy-browser.mjs` after installing the browser dependencies. Set `CHROMIUM` to a local executable if necessary. The test captures the first complete WebGL frame at 1360 × 765 for the approach, tower, lane and village. Each view starts in a fresh browser context with its own checkpoint. The test fails on a shader error, missing texture or blank frame.

Set `SUBJECT` to an earlier checkout and choose a separate `OUTPUT` directory to produce the same four views for comparison. Use `node tests/bluff-browser.mjs` to check keyboard and touch interactions, movement, the return from the overlook and the transition into Alder Hollow.

## Graphics and route checks

- `node tests/surf-browser.mjs` holds W through the quick landing and the touch stick through the full approach after the cinematic skip. It checks the squad, both camera modes, boot wakes, shader errors, depth, stamina, and time to the sand. Set `OUTPUT` for screenshots.
- `node tests/swim-browser.mjs` checks that the boat team wades, then separately exercises swimming and treading water offshore and crawling on the beach.

`node --test tests/*.test.mjs` (after `npm ci --prefix tests`) checks the actual GI clips, terrain triangles, crowd joints and boots, and the relationship between the breach geometry and collision gate. The portrait tests also check that faces share geometry, the body stays intact, the two speakers face one another on a rolling deck and the pose resets cleanly. The gait tests cover changing speed and stopping inland.

`wall-route.mjs` is a full-route gameplay regression. Supply `GAME_URL` (ending in `/`), `SUBJECT` (the checkout expected to match that URL), `SCREEN=desktop` or `touch`, and `OUTPUT`. It verifies the HTML, scripts and GLB bytes actually loaded; starts and skips the intro via player controls; and drives from surf to wall by keyboard or emulated joystick. `BASELINE=1` selects the older five-asset manifest and disables the new timing limit. The manual Pages workflow runs it on both viewports. For an offline checkout, use `GAME_URL=http://checkout.test/` and `OFFLINE_THREE` pointing to the unpacked `three@0.165.0` package. `CHROMIUM` optionally selects a system Chromium.

The harness samples three intro times with the game's cinematic seek and advances the actual simulation between inputs at 30 Hz. Reported intervals are game seconds, not device performance measurements. The wall sequence records contact, first observed visible gap, movement past the collision stop and crossing the wire (z < −190). Deaths and normal respawns are recorded, not suppressed. A separate wall-squad still turns the player's view toward a nearby actor and hides the HUD for inspection; it does not move the actor.

`Soldier visual checks` runs four independent captures for each PR: actual base and head checkouts, on a 1280×720 desktop and an 844×390 landscape touch viewport. Manual dispatch tests the **fixed public GitHub Pages site**, on both viewports, against the selected ref. Dispatch on the revision you expect to be deployed. There is no deploy step; a stale deployed HTML, script, or GLB fails the identity check.

Each `soldier-{source}-{screen}` artifact contains full browser-rendered PNGs and `capture.json`. Compare matching filenames side by side. The trace gives revision, asset digests, player positions, game times, active clips, stance/lean samples, staging, and errors. The 11 images are chronological: rail brace, returned look, sprint, stop, crouch transition, held crouch, rise, standing, wave, response window, grip. Natural variation in soldiers, terrain, battle effects, and event timing means these are **not** pixel-equality goldens. Review the visible hands, eye lines, delayed response and readability; a green job isn't an aesthetic verdict.

Chromium runs muted with SwiftShader, DPR 1, and the game's low quality setting. No renderer, animation, screenshot or input handlers are replaced. Start, skip, movement and stance use player controls, including genuine Chromium touch events for the joystick/toggles. On head and Pages the phone switches view in the Controls panel. Earlier touch builds use the preexisting third-person URL. To isolate sprint from the game's deep-water movement penalties, the harness moves the player to dry sand after the actual landing. Desktop advances the uncaptured boat passage using native simulation steps after Space skips the intro; all control and pose captures run at the browser’s normal frame cadence. The trace checks that the same gear meshes stay attached to the original two actors after landing. For the three closeups only, the HUD is hidden and the camera follows real actors on dry sand. If an unobstructed pair is unavailable, their positions are staged and recorded. The game gesture API cues only the sender; frames are sampled to check that one listener actually starts posing after a delay. This does not measure how often the encounter occurs. The final frame is an oblique close-up of an AI soldier’s carry. Browser emulation does not certify performance, audio quality, or physical phone hardware.

### Crawl and low cover

Run `node tests/crawl-browser.mjs` and `SCREEN=touch node tests/crawl-browser.mjs` with `OUTPUT` set to an evidence directory. The offline fixture stages the player just seaward of a generated timber or log after the surf sequence. It checks the HUD against the nearest live threat, exercises actual stance inputs, and captures rendered frames. Cover varies with generated geometry, attack direction, and movement during capture. No invulnerability or hit overrides are used.
