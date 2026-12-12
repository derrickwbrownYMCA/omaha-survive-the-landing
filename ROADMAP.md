# Omaha development roadmap

[High Water design and controls](GAME_DESIGN.md) · [Simulation](prototype/mission.mjs) · [Replay cases](tests/fixtures/high-water-v1.json)

Keep HTML, JavaScript and Three.js as the shipping platform through a playtested 15–20 minute demo. Keep GitHub as the source of truth and run checks on pull requests. **Cloudflare hosting with automatic deployment is the next infrastructure milestone.** Decide on Unreal Engine 5 and C++ after the demo, before committing to a full campaign.

## 1 · Review the separate squad prototype

**Current stage.** Review `codex/omaha-demo-design` at `/prototype/` locally. The published landing and field book stay on the existing GitHub Pages revision. Merging into the Pages branch can expose every new static file, even if the menu has no link. Keep this branch unmerged pending review.

This branch also has a separate [opening through Level 0](README.md#review-the-opening-and-level-0) at `/`. Try answering the knocks on one crossing and skipping them on the next. Check whether the white pennant and the sound alone help players recognize where to meet. The landing and field book share the reply. High Water still has an independent roster and checkpoint.

Play two runs without reading the solutions. Keep Ives on the first run and keep the cart on the second. Take note of the moment you realize what changed. Refresh during a trip and inspect the report and the squad book at the end.

- Can a player explain a blocked order and find a way to recover it?
- When did the player learn a name without opening the book?
- Does saving the register feel worth time that could go to a squadmate?
- Do both paths seem worth replaying, even after the player learns the fastest route?

A review should settle the story premise, cast, usefulness of the overhead view, tide model and which consequences should carry into the longer demo. Adjust the balance if sending Pike is always the obvious choice. A decision to carry the story forward is separate from a decision to publish it.

### Verify the prototype

From the repository root, using Node 22 or newer, run the unit suite and the browser checks.

```sh
node --test tests/*.test.mjs
npm ci --prefix tests --ignore-scripts --no-audit --no-fund
tests/node_modules/.bin/playwright install chromium --only-shell
node tests/high-water-browser.mjs
```

The existing GitHub pull request workflow picks up the rules tests. The separate Playwright script uses the checkout fixture, a locked local copy of Three.js and Chromium. Set `CHROMIUM` to use a system executable. Cover keyboard, touch, reload between buildings, lost storage access, missing 3D dependencies, ending and replay. Keep real-device checks in the review plan.

## 2 · Move hosting to Cloudflare after review

**Planned only.** Use [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/) and [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) with the GitHub repository. Keep the existing URL available while comparing the two hosts. No server-side gameplay or player accounts are needed.

1. **Build a clean site folder.** Copy an explicit list of approved game files into `dist/`. Include the root entry, campaign, shared modules and runtime assets. Exclude the prototype until approved, repository metadata, design files, dependencies, test fixtures and reports. Verify every referenced file against that folder.
2. **Make URLs portable.** Audit the current GitHub Pages prefix in the landing, README, campaign checks, wall route and visual workflow. Test at the domain root and under a repository prefix. Confirm deep links, module MIME types, models, fonts and audio. Return real 404s for missing assets.
3. **Connect the approved repository.** Give the Cloudflare GitHub integration access to this project. Restrict automatic production builds to protected `main` with passing GitHub checks required before merge. Add the prototype browser script to CI when its route is approved. Use a separate, access-controlled review environment for branches. Do not auto-publish work in progress.
4. **Prove the release path.** Test a candidate against the same commit as GitHub Pages. Run desktop and touch smoke checks on the built site. Test fresh loads, cached reloads and a slow connection. Revalidate HTML and unversioned modules. Give immutable caching only to content-versioned files.
5. **Protect existing saves.** Storage belongs to an origin. A new hostname cannot read the Pages checkpoint. Before redirecting players, test an explicit versioned export and validated import of the existing beach, field-book and photo data, or keep the old address available for existing runs.
6. **Rehearse rollback and approve cutover.** Verify a known-good deployment can be restored and Pages can still be reached. Once approved, verify a passing merge deploys the matching SHA automatically and a failing branch cannot reach production. Update public links only after checking the release.

## 3 · Connect the beach to Les Prés Creux

Keep the prototype rules independent while adapting the landing a piece at a time. Preserve existing play modes and their saves until a replacement passes review.

| Boundary today | Responsibility | Future native equivalent |
| --- | --- | --- |
| [Squad](prototype/squad.mjs) | Eight stable IDs, paired relationships, morale, trust and presence | Plain records keyed by stable IDs |
| [Mission](prototype/mission.mjs) | Available commands, cost, state transition, ending and replay | Deterministic C++ library with integer values and enums |
| [Story](prototype/story.mjs) | Locations, replies, ledger and ending text | Localized data keyed by command and person |
| [Browser controller](prototype/game.mjs) | Input, accessibility, UI, audio and local checkpoint adapter | Engine input, UI and save adapters |
| [World](prototype/world.mjs) and [field map](prototype/map.mjs) | Scene, motion and projection of the same state | Actors, animation and camera driven by the same events |

- Bind named companions to stable IDs through the first-person landing. Define interruption and retry behavior before connecting the existing replacement-soldier loop. An evacuated companion must stay absent on reload and across scene changes.
- Pass one squad state through the seawall and the inland handoff. Record accepted commands. Keep renderer timing, dialogue strings and scene objects out of the rules. Add explicit migrations or retain the old interpreter if the meaning of saved commands changes.
- Reuse a common transition test for both directions of travel, interrupted trips and all endings. Use the replay examples as a language-independent contract. For each history compare minutes, people moved, names, ending, Ives’s status and the morale of Soto, Lyle and Rusk.

## 4 · Finish and playtest the browser demo

Build the landing, crossing, washhouse and register handoff to the [pacing plan](GAME_DESIGN.md#target-for-the-connected-demo). Give companions distinct silhouettes, voices and gestures. Replace the blanket placeholders with individual performances. Stage the last exchange using the actual saved names. Check history, original authorship and asset licenses.

Proposed exit criteria for two rounds of observed playtests with new players on desktop and physical phones follow.

- Typical first runs take 15–20 minutes, with time spent reading recorded separately.
- Players can name a companion, explain a consequence from the beach and finish without a facilitator.
- Both beach decisions appear in successful runs. No required action depends on sound, color or precise pointer aim alone.
- Profile load time, memory, frame pacing and thermal slowdown on the devices tested. Aim for sustained 30 fps on a representative midrange phone and 60 fps on the reference desktop. Record device and browser versions with the results.
- Checkpoint recovery, transitions and all endings pass after the final content changes. Resolve progression blockers before testing a new engine.

## 5 · Decide on Unreal Engine 5 and C++

After playtesting, time-box a native experiment to the same yard, same decision and same replay cases. Start with a small C++ rules library and compare its output to the JavaScript fixtures. Connect it to one UE5 scene only once the outcomes match.

Compare visual improvement, frame pacing, install size, device reach, iteration time, accessibility, asset conversion and maintenance cost against the tested browser build. Record the evidence and choose whether to continue in the browser, fund a separate native edition or revisit the question later. Scope the full campaign after that decision.
