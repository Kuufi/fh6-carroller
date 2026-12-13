const byId = (id) => document.getElementById(id);
const classOf = (car) => car[3].split(' ').at(-1);
const carByName = new Map(cars.map((car) => [car[1], car]));
const classSelect = byId('class');
const players = byId('players');
const premium = byId('premium');
const names = byId('names');
const lineup = byId('lineup');
const startMarkup = lineup.innerHTML;
const rollButton = byId('roll');
const shareButton = byId('share');
const feedback = byId('feedback');
const linkWrap = byId('link-wrap');
const resultLink = byId('result-link');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let draws = [];
let rolling = false;
let revision = 0;

for (const name of ['D', 'C', 'B', 'A', 'S1', 'S2', 'R', 'X']) {
  if (cars.some((car) => classOf(car) === name)) classSelect.add(new Option(name, name));
}

function pool() {
  return cars.filter((car) =>
    (premium.checked || !car[6]) &&
    (!classSelect.value || classOf(car) === classSelect.value)
  );
}

function rerollPool() {
  const claimed = new Set(draws.map(({ car }) => car));
  return pool().filter((car) => !claimed.has(car));
}

function updateControls() {
  const eligible = pool().length;
  byId('count').textContent = eligible < Number(players.value)
    ? eligible + ' eligible. Widen your filters to roll for every player.'
    : eligible + ' eligible';
  rollButton.textContent = players.value === '1' ? 'Roll car' : 'Roll cars';
  rollButton.disabled = rolling || eligible < Number(players.value);
  shareButton.disabled = rolling || !draws.length;
  shareButton.textContent = draws.length > 1 ? 'Copy lineup link' : 'Copy result link';
  for (const control of [players, classSelect, premium, ...names.querySelectorAll('input')]) {
    control.disabled = rolling;
  }
  const canReroll = !rolling && rerollPool().length > 0;
  for (const button of lineup.querySelectorAll('.reroll')) button.disabled = !canReroll;
}

function updateNames() {
  const count = Number(players.value);
  names.hidden = count === 1;
  for (let i = 0; i < names.children.length; i++) names.children[i].hidden = i >= count;
  updateControls();
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

for (let i = 1; i <= 4; i++) {
  const label = element('label', '', 'Player ' + i);
  const input = document.createElement('input');
  input.type = 'text';
  input.maxLength = 32;
  input.placeholder = 'Optional name';
  label.append(input);
  names.append(label);
}

function card(draw, index, shared) {
  const section = element('div', 'result', '');
  const title = element('h2', '', draw.car[1]);
  const details = element('p', 'details', [draw.car[3], draw.car[2], draw.car[6] || draw.car[5]].filter(Boolean).join(' · '));
  const tread = element('div', 'tread', '');
  tread.setAttribute('aria-hidden', 'true');
  const reroll = element('button', 'reroll', 'Reroll');
  reroll.type = 'button';
  reroll.setAttribute('aria-label', 'Reroll car for ' + draw.name);
  reroll.addEventListener('click', () => roll(index));
  section.append(element('p', 'eyebrow', shared ? 'SHARED DRAW · ' + draw.name : draw.name), title, details, reroll, tread);
  return section;
}

function render(shared = false) {
  if (draws.length) lineup.replaceChildren(...draws.map((draw, index) => card(draw, index, shared)));
  else lineup.innerHTML = startMarkup;
  updateControls();
}

function shareUrl() {
  const url = new URL(location.href);
  url.hash = new URLSearchParams({ lineup: JSON.stringify(draws.map(({ name, car }) => [name, car[1]])) }).toString();
  return url.href;
}

function readDraws() {
  const params = new URLSearchParams(location.hash.slice(1));
  if (params.has('car')) {
    const car = carByName.get(params.get('car'));
    return car ? [{ name: 'Player 1', car }] : [];
  }
  try {
    const entries = JSON.parse(params.get('lineup'));
    if (!Array.isArray(entries) || entries.length < 1 || entries.length > 4) return [];
    const result = entries.map((entry, index) => {
      if (!Array.isArray(entry) || typeof entry[0] !== 'string') return null;
      const car = carByName.get(entry[1]);
      return car ? { name: entry[0].trim().slice(0, 32) || 'Player ' + (index + 1), car } : null;
    });
    return result.every(Boolean) ? result : [];
  } catch {
    return [];
  }
}

function syncResult() {
  revision++;
  rolling = false;
  draws = readDraws();
  if (draws.length) {
    players.value = String(draws.length);
    draws.forEach(({ name }, index) => { names.children[index].querySelector('input').value = name; });
  }
  updateNames();
  render(true);
  linkWrap.hidden = true;
  feedback.textContent = location.hash && !draws.length ? 'This result link does not match the roster.' : '';
}

function randomIndex(length) {
  return Math.floor(Math.random() * length);
}

async function animate(indices, eligible, ticket) {
  if (reduceMotion.matches) return;
  const cards = indices.map((index) => lineup.children[index]);
  cards.forEach((card) => {
    card.classList.add('rolling');
    card.querySelector('h2').setAttribute('aria-hidden', 'true');
    card.querySelector('.details').textContent = 'Rolling…';
  });
  for (let frame = 0; frame < 9 && ticket === revision; frame++) {
    for (const card of cards) card.querySelector('h2').textContent = eligible[randomIndex(eligible.length)][1];
    await new Promise((resolve) => setTimeout(resolve, 55 + frame * frame * 2));
  }
}

async function roll(index) {
  if (rolling) return;
  const single = index !== undefined;
  const eligible = single ? rerollPool() : pool();
  const count = single ? 1 : Number(players.value);
  if (eligible.length < count) return;
  const ticket = ++revision;
  rolling = true;
  const available = eligible.slice();
  const pick = () => available.splice(randomIndex(available.length), 1)[0];
  const next = draws.slice();
  if (single) {
    next[index] = { ...draws[index], car: pick() };
  } else {
    next.length = count;
    for (let i = 0; i < count; i++) {
      const typedName = count > 1 ? names.children[i].querySelector('input').value.trim() : '';
      next[i] = { name: typedName || 'Player ' + (i + 1), car: pick() };
    }
    lineup.replaceChildren(...next.map((draw, slot) => card(draw, slot, false)));
  }
  updateControls();
  linkWrap.hidden = true;
  feedback.textContent = 'Rolling…';
  await animate(single ? [index] : next.map((_, slot) => slot), eligible, ticket);
  if (ticket !== revision) return;
  draws = next;
  rolling = false;
  history.replaceState(null, '', shareUrl());
  render();
  if (single) lineup.children[index].querySelector('.reroll').focus({ preventScroll: true });
  feedback.textContent = single ? draws[index].name + ' rolled ' + draws[index].car[1] + '.'
    : draws.map(({ name, car }) => name + ' rolled ' + car[1] + '.').join(' ');
}

rollButton.addEventListener('click', () => roll());
shareButton.addEventListener('click', async () => {
  const url = shareUrl();
  const ticket = revision;
  try {
    await navigator.clipboard.writeText(url);
    if (ticket === revision) feedback.textContent = 'Link copied. Paste it into your group chat.';
  } catch {
    if (ticket !== revision) return;
    resultLink.value = url;
    linkWrap.hidden = false;
    resultLink.focus();
    resultLink.select();
    feedback.textContent = 'Copy the selected link to share your result.';
  }
});

const garage = document.querySelector('.garage details');
const search = byId('search');
function renderRoster() {
  const term = search.value.trim().toLocaleLowerCase();
  const matches = cars.filter((car) => car.join(' ').toLocaleLowerCase().includes(term));
  const rows = document.createDocumentFragment();
  for (const car of matches) {
    const row = document.createElement('li');
    const name = document.createElement('strong');
    const info = document.createElement('span');
    name.textContent = car[1];
    info.textContent = [car[3], car[6]].filter(Boolean).join(' · ');
    row.append(name, info);
    rows.append(row);
  }
  byId('cars').replaceChildren(rows);
  byId('matches').textContent = matches.length + (matches.length === 1 ? ' car' : ' cars');
}
garage.addEventListener('toggle', () => { if (garage.open) renderRoster(); });
document.querySelector('.nav').addEventListener('click', () => { garage.open = true; garage.querySelector('summary').focus(); });
search.addEventListener('input', renderRoster);
players.addEventListener('change', updateNames);
classSelect.addEventListener('change', updateControls);
premium.addEventListener('change', updateControls);
window.addEventListener('hashchange', syncResult);
syncResult();
