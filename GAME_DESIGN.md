# Omaha · High Water

**Working design and playable squad prototype** · [Development roadmap](ROADMAP.md) · [Prototype entry point](prototype/index.html)

At Omaha Beach, a corporal has to count his own men. A mile inland, a laundry owner asks him to count six strangers. By nightfall, the numbers in his pocket may be the only way their families can find them.

The first playable study asks one question. **Will you spend a minute hearing someone out when you can see what that minute costs?**

## Play this build

On the prototype branch, start a static server from the repository root.

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Open [High Water](http://127.0.0.1:4173/prototype/) in a modern browser. The landing at the root and the existing field book under `/campaign/` remain separate. This short overhead study starts on the sand. The continuous first-person landing and the 15–20 minute demo are future work.

- Select **Begin mission**. Click or tap a named marker to walk there and see the available decisions. Ground clicks, WASD and the arrow keys also move Rusk. E approaches the suggested location.
- **Squad** or Q opens the roster. Choose a person to see his last memory, morale, closest relationship and, for the seven companions, trust in Rusk. Esc closes a panel or opens the menu.
- There are ten **fictional minutes** until the lane floods. Confirmed orders spend them. Moving, reading, inspecting a choice and stepping away from the screen cost nothing.
- A trip starts at the washhouse. Lead the group to the cider loft and choose **Bring them inside**. You can deliver a group even at zero minutes if you already paid for the trip.
- Try a second run with the opposite decision at the cart. Check who comes through the gate and ask the same person for help.

The last confirmed order saves locally when the browser permits it. Resume restores that decision, including a party between buildings. Exact foot position is temporary. **New run** replaces the prototype checkpoint. No other Omaha checkpoint is read or changed.

## The morning of 6 June 1944

**Omaha Beach.** Len Rusk counts seven answers over the surf. The last comes from Ben Ives, whose foot has been caught under a handcart. Ben says he can walk. His friend Nico Soto has heard him say that before. Two men from the shore party offer Ben a place on a launch. The incoming sea is already turning the loose wheel.

**The seawall.** Odile Coste runs a laundry in the fictional hamlet of Les Prés Creux. Six wounded men have been carried into her washhouse. She tied numbered brass laundry checks to the blankets and wrote down the names while she could still hear the answers. A blue stripe on the door records the last flood. She needs the loft opened and the only dry path found. She knows which steps will hold. Rusk decides who goes ahead.

**Les Prés Creux.** Each time the squad crosses the yard, fewer blankets lie beside the washhouse. The names are a separate job. The book is too wet to carry intact. Fenn can copy three entries at a time. A man left waiting under the pear tree falls silent. The only person who understands why is the man who once helped him move a piano.

**The last crossing.** Odile closes the lane. A lamp shines in the loft. If people remain across the water, there may be a second lamp on the washhouse stairs. The report pairs every brass number with the name recovered and the last known location. Uncertainty stays in the record. The game never declares a person dead merely because Rusk lost sight of him.

## Eight people, including the player

| Person | Habit and voice | What can change |
| --- | --- | --- |
| **Cpl. Len Rusk** · player | Cleveland streetcar conductor. Counts twice and always promises to come back. | Can take the heavy end with Ames. Each trip costs morale and another turn takes longer. |
| **Ben Ives** · joiner | Saves scrap wood. Made a crib for Soto’s daughter from a packing box. | Walks inland with a friend or leaves on a launch. His place in the book stays his. |
| **Nico Soto** · driver | A produce driver who knows how much weight a wheel will take. Falls quiet when a friend goes missing. | Will work beside Ives. If Ives leaves, Soto needs to hear where he went before he will move the cart. |
| **Cal Reed** · porter | Laughs and counts aloud to conceal how hard he is breathing. | Can lead with Lyle or spend a minute helping him recover their shared rhythm. |
| **Will Lyle** · bearer | Asks for a corner to hold. A job steadies him. Waiting does the opposite. | Being passed over on the first trip breaks his count and strains his bond with Reed. |
| **Gil Pike** · route finder | A mail carrier who remembers every back gate on a flooded street. | Finding the orchard path saves a minute on every crossing. He and Fenn grow closer while saving names. |
| **Mack Fenn** · clerk | A former typesetter who asks for each spelling twice. | Can secure the first three names early. Every copied page changes the report and his trust in Rusk. |
| **Kit Ames** · orderly | Night baker. Asks strangers about breakfast to keep them talking. | Shares Rusk’s burden. His trust and their bond grow when Rusk takes a turn. |

The roster has four close pairs. Each person has an independent morale value, a bond with their partner, a last memory and a presence status. Morale runs from **shaken** through **uneasy** and **steady** to **resolute**. Trust and bonds also run from zero to three. These numbers make the prototype inspectable. In the demo, posture, a hesitation or a reply should tell the player what has changed before they open the book.

### What a choice costs

| Moment | Spend | Consequence |
| --- | --- | --- |
| Cart | 1 minute | Stay with Ives to keep all eight and lose the cart. Keep the cart and Ives is evacuated. Rusk loses morale and Soto loses trust. |
| Seawall | 1 minute | Pike shortens all trips to two minutes. Fenn saves three names and the only legible copy of Arthur Pell’s note home, but trips take three minutes. Without the cart the long route can move at most four people. |
| Pear tree | 1 minute per conversation | Tell Soto which launch took Ives or have Reed count with Lyle. A specific relationship reopens a blocked option. |
| Washhouse | 2 or 3 minutes per trip | Reed and Lyle or Ives and Soto can each take two once. Rusk and Ames can take two again at a one-minute premium. Soto can take up to three twice with the cart. |
| Laundry book | 1 minute per page | Copy three names. A name survives even if its owner is still waiting. |
| Loft | Already paid | Confirm delivery or, with no one in transit, explicitly close the lane early. |

A blocked choice explains the reason. A spent pair rests at the loft. The game never silently substitutes a different person. Trust gates Soto’s return and the Reed–Lyle bond gates their shared trip. Other relationship changes are recorded for the player and future writing. No hidden dice decide whether an order succeeds.

### Dialogue in context

> “Which boat, Len? You didn’t even ask which boat.”
> **Soto**, watching Ives leave

> “Five flights, Cal. You said the piano was going on the ground floor.”
> **Lyle**, finding his voice under the pear tree

> “Look at me, Len. You’re trying to take both ends.”
> **Ames**, when the player volunteers

### What lasts

**Six names, six men** means everyone reached the loft and the register is complete. **The brass numbers** means everyone arrived but some names are missing. **Two lamps** leaves people on both sides. **Across the cut** leaves all six at the washhouse. The ending also remembers what happened to Ives and whether anyone stopped for Soto or Lyle.

Two runs can save all six names and men yet leave very different squads. Compare the first two [replay examples](tests/fixtures/high-water-v1.json). One ends with eight present and two pairs resting. In the other, Ives is away, Soto is exhausted and Lyle is still shaken.

For the longer demo, let the final handoff pay off those differences. A clerk asks Rusk to identify a man by number. Fenn can answer from a saved page. Otherwise the player must leave the entry open. Soto either sits with Ben, sends a note to a known launch, or stays by the road asking after him. These are proposed scenes. The prototype currently delivers the consequences through text, roster and ledger.

## Target for the connected demo

| Elapsed play time | Experience to build and test |
| --- | --- |
| 0–2 min | Aboard the landing craft, have the player count the voices and learn two names through a small task. |
| 2–7 min | Play the first-person crossing. Reach Ives and decide who stays with him. Carry the same roster to the steps. |
| 7–9 min | Let the sound fall away at the seawall. Hear Odile, send Pike or Fenn ahead and follow the new route inland. |
| 9–16 min | Move through the yard, get people above the flood, listen to the squad and preserve what can be saved from the book. |
| 16–18 min | Hand over the register and see the result of the first decision. Offer replay after the last exchange. |

These are pacing targets for a first playthrough. Test actual elapsed time separately from the tide budget. Keep the player in control during dialogue. Use the brass check, the wheel and the blue flood mark to connect the scenes. Make the sound of the cart or its absence audible before the next line.

## Presentation and authorship

The original story, people, dialogue, geography and choices are fictional. The supplied design reference informed the use of a small persistent squad, contextual decisions and visible morale. Cinematic references guide the intimacy of the camera, the contrast between noise and silence and the space given to an aftermath. Write every exchange and stage every scene for these people. Review historical geography, tides, civilian experience, language and uniforms before treating any detail as documented history.

The study uses low-poly Three.js scenes, animated squad models and blankets for the six people. Dialogue is captioned. Surf sound is opt-in. Reduced motion shortens marker travel and stops ambient drift. A field map keeps the same decisions playable if WebGL or the renderer dependency fails. Test on physical phones and with keyboard-only players before signing off accessibility.

The study reuses the repository’s [asset credits](README.md) for the Quaternius body and animations and transitking wave recording, both CC0. Barlow Condensed, IBM Plex Mono and Source Sans 3 are bundled as Latin WOFF2 files with their [open font licenses](prototype/fonts/). Keep a source and license record for every later addition.
