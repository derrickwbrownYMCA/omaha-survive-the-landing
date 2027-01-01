# Omaha: Survive the Landing

A browser-based first-person survival prototype inspired by the Normandy landings.

## Play
https://derrickwbrownYMCA.github.io/omaha-survive-the-landing/

Enable GitHub Pages at Settings → Pages → Deploy from a branch → main / (root) if it isn't live yet.

## Eight-person squad prototype

The landing uses 50 US infantry slots at every setting. The 22 aboard include seven named squadmates. Twelve start on the beach and sixteen use the background rig. The player, Len Rusk, is the eighth squad member and is separate from the 50. German crews are counted separately.

Under **Play full intro**, watch Reed and Lyle answer the knocks. On the beach, the detailed heads switch to the original faces beyond 11 metres and return within 9 metres. The same characters use the new heads inland. The original rig, animation clips and camera cues are unchanged. If the optional face model fails to load, the game uses the original animated portraits.

**Made with [Crayon Humans by Crayon](https://github.com/hyp3rclaw/crayon-humans/tree/981ae1af7c30320dabbd6199372987884667cacc)**. The exported artwork in [squad-faces.glb](assets/models/squad-faces.glb) is © 2026 Crayon, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with a CC0 MakeHuman base. For Omaha, the eight sculpts were cropped to the head, refitted to the GI skeleton, retextured and reduced to one mesh per person with five expression controls. The character builder is not needed at runtime.

## Review the opening and Level 0

From this branch, run `python3 -m http.server 4173 --bind 127.0.0.1` and open [The Landing](http://127.0.0.1:4173/). The published game stays on its existing revision during review. The separate [High Water squad prototype](GAME_DESIGN.md) has its own save.

1. Choose **Play full intro**. When Reed taps the rail, press **E** or tap **Knock twice**. There’s a second chance just before the intro ends. **Jump into the surf** still skips the crossing.
2. Finish the landing with the same soldier and choose **Continue inland to the bluff**. A replacement soldier starts without the previous soldier’s reply.
3. In **Above the wall**, carry the blanket or go straight to the tower. If you answered on the boat, try **Tap twice on the tank** before you take the village road. Look back downhill to see the crossing. Either route lets you continue to Chapter 1.

The two knocks are audible with sound enabled and have a visual cue for muted play. The new title illustration was generated for Omaha. The animated boat scene keeps the original skeleton and all eight camera shots.

Choose **Meet the squad** to learn the eight faces. In the first shot, watch Reed and Lyle when you answer the knocks, then try staying quiet. The hull creaks, water washes past, and the men breathe between lines. Dialogue is captioned. The eight camera shots keep their original timing.

At the bluff, follow the wheel tracks uphill. Carry the blanket to see it spread beneath the paper at the tower. Walk up to someone in the circle and press **C** or tap **Check in** for a personal reply. Try it again after bringing Webb up from the bank. Choose **Look back downhill** to see the crossing. Reduced motion skips the dissolves, wind animation and blanket handoff. Open **Field Book → Squad roll** for notes on the crossing and your choices. The roster follows the checkpoint. A missing man is marked unaccounted for, and the surviving pairs reappear along the inland route. Webb, Ellis, Bell and Lane are separate from the eight. Older saves with no roll still work.

The intro waits for the animated squad. If the model download fails, select **Retry intro** to try again. You can still jump into the surf with simplified figures or use the inland field book. The standalone review file includes the squad model and decodes it locally.

At the bluff and inland, you can use the illustrated map while the squad loads. If the download fails, **Retry 3D** restores the current scene without restarting the chapter. Any choices made on the map carry over.

## After the wall: the inland field book

Finishing the bluff brings you to the white pennant on the water tower. The landing menu also has **Start at the bluff** for players who want the non-combat inland chapters without playing the 3D opening. Follow the marked landmarks or the matching action buttons; mouse, touch, and Tab/Enter all work. Each action saves a local checkpoint in this browser. Use **Open inland checkpoint** from the landing menu to return.

- **The Missing Three:** walk Alder Hollow in third person. Use WASD or arrows (touch: the lower-left stick), drag to look, and press E or tap **Interact** near a landmark. The markers and field-book buttons also allow direct visits. Investigate the pump or meet Ellis or Bell first; the person you meet follows you to the crossing. Stopping saves your position.
- **The Long Road:** explore the washed-out crossing in third person with your Chapter 1 companion. Walk the inland switchback, pine ridge, and far-bank orchard together, or split along the narrow bank path and signal across the flooded valley to reunite at the old gate. Stopping saves your position.
- **Roll Call:** search the orchard, reunite in the schoolhouse, and mark each person present yourself.

The field book tells a fictional story. The prologue and Chapters 1–4 use Three.js and the landing’s local animated soldier model. If WebGL or the renderer is unavailable, the story remains playable through the illustrated field book. Run `node --test tests/*.test.mjs` for the simulation and campaign graph checks.

## The tower and village road

Open [the bluff](campaign/#rally) to start at the foot of the track. Walk to the white pennant, then take the road between the cottages into Alder Hollow. **P** takes a field photo. The camera positions, interaction distances and choices are unchanged.

The two scenes share windblown hedgerows, sunlight, mist and drifting smoke. Reduced motion holds the environmental animation still. Keep [the local surface maps and credits](assets/normandy/CREDITS.md) with the game when deploying. A missing map falls back to a solid base colour. The renderer loads these files only for the first two inland scenes.

## Landing-party animation
The first ten seconds follow two men at the gunwale: one steadies himself on the rail, they exchange a look and a nod, and their shoulder blanket and netted helmet stay with them onto the beach. A nearby soldier can turn and acknowledge a wave a moment later. These beats don't need captions or audio; soldier speech is **off by default** (`?voice=1` opts in).

The third-person soldier leans into motion, settles after a sprint and shifts weight when crouching or getting up. Both hands follow the carried prop; the support hand can leave it to signal or brace. These are display poses only: movement speed, aim and weapon behavior are unchanged.

## The beach in Prototype 4.8

**Jump into the surf** starts as the ramp drops. Hold **W** or **↑**, or push the left stick forward. The craft stops in the shallows and the squad fans out ahead of you. At a normal walk the 14 metres to the open beach take about four seconds. The full intro uses the same exit. Swimming is still possible if you turn back into deep water.

- All graphics settings simulate 50 U.S. infantry in addition to the player. The opening seats 22 passengers, including Rusk's seven squadmates. The beach starts with 12 more detailed soldiers and 16 instanced soldiers. Reinforcement waves reuse those instances.
- Clouds shade the sand as they move. A thin film of water reflects the sky near the surf. Nearby soldiers cast soft contact shadows, and blasts briefly light the sand they throw up. Reduced motion stops the cloud drift and fire flicker.
- In first person, press **Z** and move with **W** to see the supporting hand reach forward. Press **C** during a sprint to dive. Switch views with **T** to watch the soldier settle onto the slope and get back up. Fire with the left mouse button or **F**. Emptying a weapon with rounds in reserve starts its reload. The M1 Garand takes a clip from above, while the Carbine, BAR and Thompson take magazines from below.
- Direct hits splinter wooden crates and logs. Once they break, they stop blocking shots. Shells carve hollows in the open beach that give more protection when prone. Nearby landing craft can catch fire. These changes stay when a replacement soldier arrives. Reload the page to start with a fresh beach.

Deploy the root page with its modules and assets, including `opening/landing.mjs`. To check this release locally, run `npm ci --prefix tests` and `node --test tests/*.test.mjs`. The desktop and touch landing check is in `tests/surf-browser.mjs`.

## The beach in Prototype 4.6

- Watch a burst cross the sand. Successive rounds follow one another, with separate sprays for sand and surf, splinters for wood and short sparks and ricochet sounds for steel. Close hits and explosions can briefly spatter the edges of the view. Reduced motion disables that overlay. Blast ringing has a cooldown and hearing recovers gradually.
- Switch to third person with **T** and move with **W**. Press **Z** on dry ground to crawl, or press **C** during a sprint to dive. Nearby boots and crawling soldiers leave fading marks. The body follows the local slope and the rifle rides along the right forearm. Travel distance drives the crawl cycle, camera movement and scrape sounds.
- Nearby soldiers check cover against the direction of fire. When one rifle covers a move, the others can advance. Casualties can make men hesitate, and reloads and smoke can rally them. A rescued soldier can return the favour with a longer burst of covering fire. This memory belongs to the current soldier and resets on replacement.
- The new modules are `beach-contact.mjs` and `fire-team.mjs`. Include both alongside the landing page when deploying. Run `npm ci --prefix tests` and then `node --test tests/beach-contact.test.mjs tests/tactics.test.mjs tests/crawl-clip.test.mjs tests/preview-assets.test.mjs` to check the rig, cover, effects budgets, squad behaviour and assets.

## Crawling realism (December 2026)
The crawl clip now uses a more measured, grounded elbow-and-belly crawl:
- A supporting hand stays on the sand and pulls back at a steady rate while the other hand recovers.
- Shoulders twist and roll, hips counter-rotate and shift weight, and the head stays oriented forward.
- Wrist targets compensate for torso movement, reducing hand sliding; elbows are kept out of the ground.
- Player and AI crawl cycles are timed to their actual crawl speed rather than a fixed rate.
- All poses are baked on model load; there is no per-frame IK performance overhead.

The crawl tests cover the motion curves and sample the GI skeleton across a full loop. Headless Chromium checks covered the player pose and a staged encounter. Physical phone performance and audio by ear still need testing.

## Soldier realism (v4.5)
The boat and field book use six original face shapes from `soldier-portrait.mjs`. The near mesh combines the head, fitted helmet and tailored jacket on the existing rig. Soldiers with the same face share geometry. The distant figures retain their simpler silhouettes. Inland, `campaign/stride.mjs` keeps the two movement clips on the same step as speed changes.

Soldier realism, in six self-contained sections near the end of `index.html` (each with its own config constants and switch; `?realism=0` turns all six off):
- **Movement variety** (`SOLDIER_VARIETY`, `?variety=0`): each man has his own pace with slow surges, stride length, step-rate drift, hunch and sway, and every loop starts at his own point in the cycle, so the crowd no longer moves in step.
- **Reactions to fire** (`REACTIONS`, `?reactions=0`): men flinch at near misses, dive flat when there is no steel close by, crawl to the next obstacle and sometimes freeze behind it. Deaths and wounds fall differently (crumple, stagger, drop to the knees, pitch forward; wounded lie on their backs, sit, double over or crawl). Nearby men drag wounded comrades back to cover and kneel by them.
- **Water and sand** (`TERRAIN_GAIT`, `?gait=0`): men wade slowly and lean into the surf with splashes, slow on soft sand and shingle and sometimes stumble or trip. Clip speed now follows ground speed using the stride lengths measured from the animations, so planted feet no longer slide.
- **Appearance** (`APPEARANCE`, `?appearance=0`): per-man helmet angle, uniform shade, skin tone and kit (pack, blanket roll, entrenching tool, life belt, canteen, assault gas-mask bag, bandolier). Cloth goes darker and glossy below the highest water each man has waded through and dries slowly; sand builds up on boots and leggings, and on the front of anyone who has been lying down. One shader patch, still one draw call per man.
- **Distant soldiers** (`LOD_TUNE`, `?lodtune=0`): the low-poly switch distance follows the graphics setting (70/100/120/140 m), with hysteresis so men on the boundary don't flicker, and men far from the camera animate less often. Reactions, falls and appearance apply to the low-poly body too; arm gestures are skipped on it.
- **Voices and gestures** (`VOICES`, `?voices=0`): synthesized shouts (formant synthesis, no recorded speech), heard from where the man is and captioned when he is close: "Move!", "Get down!", "Medic!", "I got you — hang on!". Leaders wave and point forward, frightened men hold their helmets, wounded men raise an arm.

### Third-person view
- On touchscreens, open **Controls**, tap **Third-person view**, then close Controls. On a keyboard, press **T** to switch between first person (still the default) and a view from a few metres behind and above your soldier that follows where you look. Your soldier is the full v4.5 model with its animations (idle, walk, jog, sprint, crouch; rifle raised while aiming or firing) and the same wet-cloth and sand shading.
- Shots go where the crosshair is: a ray from the camera through the crosshair finds what it is on, and the round leaves your muzzle toward that point.
- The camera pulls in rather than clip through or hide behind hedgehogs, crates, the seawall, bunkers or the bluff, and eases back out once clear. Pressed right against something, it moves into your soldier's head and he is not drawn.
- Self-contained section `THIRD_PERSON` near the end of `index.html`. `?tp=0` turns it off (T does nothing). `?view=third` starts in third person. In the console: `__omaha.view('third')` or `__omaha.view('first')`.

### From v4.4
- German defenders. Each of the six bunkers now has a real embrasure with a two-man MG crew behind it (gunner and loader, the soldier model recoloured in field grey). Only heads and shoulders show through the slit, and they duck while rounds are hitting near it. Shoot the gunner and that gun stops: the loader takes it over after 5–8 s, or, if he is down too, a replacement comes up after 14–22 s. Without a loader the gun reloads much more slowly. A red X marks a hit.
- Rounds now leave where you aimed (recoil used to be applied before the shot) and wander a little: least when aiming down the sights, more when suppressed or out of breath.
- Distant soldiers (over 100 m) are drawn with a 192-triangle body instead of the 14,780-triangle one. `?lod=0` turns this off; `?fps=1` shows frame rate, draw calls, triangles and how many soldiers are low-poly.

### From v4.3
- In-engine opening cinematic: the boats' run-in to Dog Green, skippable.

### From v4.2
- New soldiers. The cartoon figure is replaced by an adult-proportioned body, painted by body part (skin, olive jacket, wool trousers, canvas leggings, boots) and equipped in code: M1 helmet, haversack with blanket roll and entrenching tool, shoulder straps, inflatable life belt, cartridge belt with pouches, canteen, and an M1 Garand without a scope.
- New movement: jog, sprint, walk and a crouched run; men behind cover crouch properly, some with rifles up; the engineer kneels at the wire; the fallen lie face down. Each soldier is one draw call.

### From v4.1
- Weapon choice on the start screen, with a drawn picture of each: M1 Garand (8-round clip, hardest hitting), M1 Carbine (15 rounds, quick, less punch), BAR (20 rounds, automatic, slows you down) and Thompson (30 rounds, automatic, short range only). The choice is remembered and can be changed with each new soldier, not mid-run.

### From v4.0
- Aim down the sights: hold the right mouse button (or press Q; AIM on mobile) for a narrower view through M1-style iron sights. A diamond marks the nearest gun slit ahead and turns green while that gun is suppressed. Movement and mouse speed slow while aiming.
- Limited ammunition: an eight-round clip plus 72 rounds in reserve, shown at the bottom of the screen with two grenades. Walking over a fallen soldier picks up two clips. Grenades are kept for the bunker.

### From v3.9
- Aerial view: the AERIAL VIEW button or V freezes the game and lifts the camera above you, so you can see where the steel obstacles are and plan a route. A yellow ring marks your position.
- Smoke is now soft and rises instead of faceted blobs that fell back down. Men in the landing craft stand on the deck and move with it.

### From v3.8
- The seawall is now the halfway point, not the end. There are no enemy soldiers in the game: the player suppresses and silences guns.
- Rifle: left-click or F (FIRE on mobile). Eight rounds, then an automatic reload. Rounds on a bunker's firing slit make that gun stop for a few seconds; firing also draws its attention. You cannot shoot from deep water.
- At the seawall, smoke marks the breach near where you arrive. The objective shows charge progress: the gap opens in about 14 seconds without covering fire, or about 8 with continuous covering fire (game time). If the engineer is hit, the next man keeps his progress; support finishes the job if no local engineer is left.
- When the wire blows, a gap opens in the wall. Climb the bluff, get to the side of the bunker, and throw a grenade (G, or FIRE when close). The gun goes silent and the run ends.
- Soldiers now carry kit built in code: a rounded steel-helmet shell, a field pack with bedroll, and a wood-and-dark-metal rifle. The corner panel follows the new stages, and bunkers are solid.
- Deadlier machine guns: they pick you out more often, stay on you longer, and hit harder. Walking upright across the beach usually gets you killed; moving between obstacles and going when a gun changes belts is the way through.
- Soldiers reworked: period colours (olive helmet, tan jacket, brown trousers), a face, smaller hands and head, matte materials, slight height variation, and a lower crouch when taking cover.
- Recorded sound for machine-gun bursts, shell bursts, distant booms, rounds striking steel, surf, the boat engine and a distant battle bed. Near misses and sand/water impacts are still synthesized.
- Sixty animated soldier figures (run, crouch, stand, fall) replace the box figures; distant background figures are unchanged.
- Directed landing: shells land near the boat on the run-in, the ramp drops into machine-gun fire and the front ranks fall, and you go under as you leave the boat.
- End screen states how many men fell around you, with what happened to Company A, 116th Infantry on this sector.
- From v3.5: six machine-gun positions with fields of fire and belt changes, cover that only works close behind an obstacle, casualties, deep water, a seawall, and knockdown/concussion effects.

URL switches for testing: `?fps=1` performance readout, `?lod=0` no low-poly bodies, `?realism=0` (or `?variety=0`, `?reactions=0`, `?gait=0`, `?appearance=0`, `?lodtune=0`, `?voices=0`) to turn the v4.5 sections off, `?tp=0` no third-person view, `?view=third` start in third person.

Controls: WASD movement, mouse look, left-click or F fire, right-click or Q aim, G grenade, V aerial view, T third-person view, Shift sprint, C crouch, E assist, R bandage, Esc pause.
Use TEST AUDIO if sound isn't playing. Chrome requires a user click to start audio.

The landing and field book serve Three.js 0.165.0 from `vendor/three/` alongside the game. Keep this directory in static builds. For upgrades, install the updated lockfile with `npm ci --prefix tests`, copy the runtime files and license listed in `tests/preview-assets.test.mjs` from `tests/node_modules/three/` with the same directory structure, and run that test.

## Draw Ascent and tactical tools
The Bangalore breach is now the midpoint of the mission. Once the wire blows, a winding **draw** opens in the bluff behind the gap. It is cut into the sand and the bluff face, lined with sandbag cover, and guarded by two sandbagged MG42 nests. Each nest falls to three rounds on its gunner, to a man on top of it, or to being taken from behind. The draw levels out on the crest. From there you can look back over the smoke, the landing craft and the surf, while a cliffside **casemate** shells the beach below. Stay out of its slit's field of fire, work round to its flank or rear, and grenade it (G) to win.
- **Smoke (X, or SMOKE on touch):** you start with 2 and can carry up to 3. You get one back for a rescued squadmate and one for a cleared nest. The canister blooms into a screen. Any MG42 sight line through it is blinded: the gun drops its lock and its rounds rarely hit. The squad uses a fresh screen to push.
- **Crouch-peek and sprint-to-dive:** press C while sprinting to dive forward onto the sand. Crouch and aim beside cover to rise over sandbags, the seawall or a crater, or to lean round a hedgehog. Peeking exposes you (cover counts for less).
- **Squadmate rescue:** up to three times a run, once each on the beach, at the wall and in the draw, a named squadmate goes down under fire. A red cross marks him and the HUD counts down his bleed-out timer. Reach him and press E or HELP, then hold still to patch him up. If you move, dive or get knocked down, the patch stops.
- The rules live in `tactics.mjs`, which has no DOM or THREE dependencies. Every quality tier uses identical gameplay rules; only the smoke and fire sprite budgets change (8 to 24 puffs per cloud). All sandbags are one instanced draw call.
- Tests: `tests/tactics.test.mjs` covers smoke blinding, dive and peek state transitions, rescue and draw/objective progression. `tests/arc-route.mjs` plays the whole arc in Chromium and saves screenshots. CI runs it on the head build.

## Testing status
- Draw Ascent: `node --test tests/*.test.mjs` passes. `tests/arc-route.mjs` played smoke, dive, peek, rescue, breach, both nests, the overlook and the casemate to the end screen in headless Chromium (SwiftShader). `visual.mjs` and `wall-route.mjs` pass on desktop and touch. Not verified: feel on a real GPU or phone, and audio by ear.
- v3.8 was syntax-checked and run in a browser through a scripted test hook (`window.__omaha`). A scripted run completed the whole sequence: reached the wall and was stopped by it, suppressed the gun, the wire blew after 17 s of covering fire, climbed through the gap, threw the grenade, got the end screen, and restarted with the wall and wire restored.
- The crossing difficulty from v3.7 is unchanged (scripted cover-using bot reached the wall 3 times in 8).
- v4.2 was syntax-checked, viewed in still screenshots (boat, surf, beach, seawall) and run once by script from boat to silenced bunker with no errors. Not verified: how the soldiers look in motion, and frame rate with sixty of them (each is about 14,800 triangles).
- v4.5 was checked in headless Chromium (software rendering) through `window.__omaha`: staged screenshots of each behaviour, 60-second battle runs with every section on and with each one switched off in turn, no page errors. Not verified: how it looks in motion on a real GPU, and the synthesized shouts by ear.
- Not verified: hands-on play, aiming by mouse, the mobile FIRE button, how the new sections look in motion, frame rate.

## Credits
- Soldier body and animations: "Universal Animation Library" (Standard) by Quaternius, CC0 — https://opengameart.org/content/universal-animation-library . Trimmed to the 14 clips the game uses.
- Machine gun: "Light Machine Gun" by KuraiWolf, CC-BY 4.0 — https://opengameart.org/content/light-machine-gun
- Distant explosion: "Big low frequency explosion boom" by Hansjörg Malthaner (Varkalandar), CC-BY 4.0 — https://opengameart.org/content/big-low-frequency-explosion-boom
- Engine: "Engine-loop heavy vehicle/tank" by Nayckron, CC-BY 3.0 — https://opengameart.org/content/engine-loop-heavy-vehicletank
- Metal impacts by BMacZero, cannon fire by Thimras, water waves by transitking (all CC0, OpenGameArt); "War sounds" by Dragout (CC0, Wikimedia Commons).
