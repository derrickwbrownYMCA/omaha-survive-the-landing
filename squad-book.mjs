import { roster, cast, recollection } from './squad-cast.mjs';

// Book-only entries: shore party members never count toward crossing losses.
const profiles = [
  ...roster,
  {
    id: 'ellis', name: 'Ellis', role: 'Shore party',
    bio: 'Keeps a road map folded small enough to fit in his shirt pocket. Back in Alder Hollow, he was the one who got the schoolhouse stove going.',
    voice: '“I’d pick that muddy climb again over losing sight of you.”',
    post: 'Stone wall',
  },
  {
    id: 'bell', name: 'Bell', role: 'Shore party',
    bio: 'Checks the straps on every ration box before it leaves the stack. There’s still schoolhouse chalk on his sleeve.',
    voice: '“Next time we hit a washed-out bridge, we stick shoulder to shoulder.”',
    post: 'Supply crates',
  },
];
const people = Object.fromEntries(profiles.map(person => [person.id, person]));

export function installSquadBook(trigger, checkpoint = () => null) {
  if (!trigger) return;
  const book = document.createElement('dialog');
  book.id = 'squadBook';
  book.setAttribute('aria-labelledby', 'rollTitle');
  book.innerHTML = `
    <header><div><small>Normandy &nbsp; / &nbsp; 6 June 1944</small>
    <h2 id="rollTitle">Squad roll</h2></div><button class="roll-close" type="button">Close</button></header>
    <div class="roll-layout">
      <div class="roll-list" role="group" aria-label="Choose a squad member"></div>
      <section class="roll-person" aria-live="polite">
        <div class="roll-photo" aria-hidden="true"></div>
        <div class="roll-page"><small class="roll-role"></small>
        <h3></h3><p></p><blockquote></blockquote><footer></footer><small class="roll-habit"></small></div>
      </section>
    </div>
    <p class="roll-credit">Squad faces · Made with <a href="https://github.com/hyp3rclaw/crayon-humans" target="_blank" rel="noopener">Crayon Humans by Crayon</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> · Sculpted, retextured and fitted for Omaha.</p>`;
  const el = selector => book.querySelector(selector);
  const list = el('.roll-list');
  function portrait(node, face) {
    node.style.backgroundPosition = (face % 5) * 25 + '% ' + Math.floor(face / 5) * 100 + '%';
  }
  function select(id) {
    const state = checkpoint();
    const person = people[id];
    const missing = state?.beachRun?.missing?.includes(id);
    for (const item of list.children) item.setAttribute('aria-pressed', String(item.dataset.id === id));
    portrait(el('.roll-photo'), cast[id].face);
    el('.roll-role').textContent = missing ? 'Unaccounted for' : person.role;
    el('h3').textContent = person.name;
    el('p').textContent = person.post ? person.bio : recollection(id, state);
    el('blockquote').textContent = person.voice;
    el('footer').textContent = person.post ? 'Post · ' + person.post : 'Paired with ' + people[person.partner].name;
    el('.roll-habit').textContent = cast[id].habit ?? '';
  }
  for (const { id, name } of profiles) {
    const item = document.createElement('button');
    item.type = 'button';
    item.dataset.id = id;
    const photo = document.createElement('span');
    portrait(photo, cast[id].face);
    item.append(photo, name);
    item.onclick = () => select(id);
    list.append(item);
  }
  el('.roll-close').onclick = () => book.close();
  book.addEventListener('keydown', e => e.stopPropagation());
  book.addEventListener('click', e => {
    if (e.target === book) book.close();
  });
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.onclick = () => {
    if (!book.isConnected) document.body.append(book);
    const state = checkpoint();
    for (const item of list.children) {
      const id = item.dataset.id;
      const missing = Boolean(state?.beachRun?.missing?.includes(id));
      item.classList.toggle('missing', missing);
      item.setAttribute('aria-label', people[id].name + (missing ? ', unaccounted for' : ''));
    }
    select(state?.beachRun?.returnedKnock ? 'lyle' : 'rusk');
    book.showModal();
  };
}
