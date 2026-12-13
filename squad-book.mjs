import { roster, people, cast, recollection } from './squad-cast.mjs';

// Shared by the landing menu and Field Book. The plate is rendered from the
// fitted game meshes, so reading the roll needs neither a renderer nor WebGL.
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
    </div>`;
  const el = selector => book.querySelector(selector);
  const list = el('.roll-list');
  function portrait(node, face) {
    node.style.backgroundPosition = (face % 4) * 100 / 3 + '% ' + Math.floor(face / 4) * 100 + '%';
  }
  function select(id) {
    const state = checkpoint();
    const person = people[id];
    const missing = state?.beachRun?.missing?.includes(id);
    for (const item of list.children) item.setAttribute('aria-pressed', String(item.dataset.id === id));
    portrait(el('.roll-photo'), cast[id].face);
    el('.roll-role').textContent = missing ? 'Unaccounted for' : person.role;
    el('h3').textContent = person.name;
    el('p').textContent = recollection(id, state);
    el('blockquote').textContent = person.voice;
    el('footer').textContent = 'Paired with ' + people[person.partner].name;
    el('.roll-habit').textContent = cast[id].habit;
  }
  for (const { id, name } of roster) {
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
