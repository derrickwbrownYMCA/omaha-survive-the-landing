# Soldier visual checks

## Landing and campaign regressions

After `npm ci --prefix tests`, run the following commands from the repo root. These checks use the local checkout and the locked Three.js package when `GAME_URL` is unset. Set `CHROMIUM` to a system Chromium executable or use Playwright's Chromium.

- `node tests/landing-browser.mjs` checks unavailable graphics, blocked storage, keyboard focus and touch targets.
- `node tests/campaign-handoff.mjs` stages an assist and the final encounter, then follows Continue Inland and verifies the checkpoint.
- `node tests/campaign-browser.mjs` exercises all four chapters, including a delayed chapter transition, the Field Book and checkpoint recovery.

## Graphics and route checks

`node --test tests/*.test.mjs` (after `npm ci --prefix tests`) checks the actual GI clips, terrain triangles, crowd joints and boots, and the relationship between the breach geometry and collision gate.

`wall-route.mjs` is a full-route gameplay regression. Supply `GAME_URL` (ending in `/`), `SUBJECT` (the checkout expected to match that URL), `SCREEN=desktop` or `touch`, and `OUTPUT`. It verifies the HTML, scripts and GLB bytes actually loaded; starts and skips the intro via player controls; and drives from surf to wall by keyboard or emulated joystick. `BASELINE=1` selects the older five-asset manifest and disables the new timing limit. The manual Pages workflow runs it on both viewports. For an offline checkout, use `GAME_URL=http://checkout.test/` and `OFFLINE_THREE` pointing to the unpacked `three@0.165.0` package. `CHROMIUM` optionally selects a system Chromium.

The harness samples three intro times with the game's cinematic seek and advances the actual simulation between inputs at 30 Hz. Reported intervals are game seconds, not device performance measurements. The wall sequence records contact, first observed visible gap, movement past the collision stop and crossing the wire (z < −190). Deaths and normal respawns are recorded, not suppressed. A separate wall-squad still turns the player's view toward a nearby actor and hides the HUD for inspection; it does not move the actor.

`Soldier visual checks` runs four independent captures for each PR: actual base and head checkouts, on a 1280×720 desktop and an 844×390 landscape touch viewport. Manual dispatch tests the **fixed public GitHub Pages site**, on both viewports, against the selected ref. Dispatch on the revision you expect to be deployed. There is no deploy step; a stale deployed HTML, script, or GLB fails the identity check.

Each `soldier-{source}-{screen}` artifact contains full browser-rendered PNGs and `capture.json`. Compare matching filenames side by side. The trace gives revision, asset digests, player positions, game times, active clips, stance/lean samples, staging, and errors. The 11 images are chronological: rail brace, returned look, sprint, stop, crouch transition, held crouch, rise, standing, wave, response window, grip. Natural variation in soldiers, terrain, battle effects, and event timing means these are **not** pixel-equality goldens. Review the visible hands, eye lines, delayed response and readability; a green job isn't an aesthetic verdict.

Chromium runs muted with SwiftShader, DPR 1, and the game's low quality setting. No renderer, animation, screenshot or input handlers are replaced. Start, skip, movement and stance use player controls, including genuine Chromium touch events for the joystick/toggles. On head and Pages the phone switches view in the Controls panel. Earlier touch builds use the preexisting third-person URL. To isolate sprint from the game's deep-water movement penalties, the harness moves the player to dry sand after the actual landing. Desktop advances the uncaptured boat passage using native simulation steps after Space skips the intro; all control and pose captures run at the browser’s normal frame cadence. The trace checks that the same gear meshes stay attached to the original two actors after landing. For the three closeups only, the HUD is hidden and the camera follows real actors on dry sand. If an unobstructed pair is unavailable, their positions are staged and recorded. The game gesture API cues only the sender; frames are sampled to check that one listener actually starts posing after a delay. This does not measure how often the encounter occurs. The final frame is an oblique close-up of an AI soldier’s carry. Browser emulation does not certify performance, audio quality, or physical phone hardware.
