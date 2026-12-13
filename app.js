const byId = (id) => document.getElementById(id);
const games = {
  fh4: { number: 4, roster: fh4Cars, source: 'https://manteomax.com/' },
  fh5: { number: 5, roster: fh5Cars, source: 'https://forza.net/fh5cars' },
  fh6: { number: 6, roster: cars, source: 'https://forza.net/fh6cars' }
};
const pageUrl = new URL(location.href);
const requestedGame = pageUrl.searchParams.get('game');
const gameId = Object.hasOwn(games, requestedGame) ? requestedGame : 'fh6';
const game = games[gameId];
const roster = game.roster;
document.documentElement.dataset.game = gameId;
document.title = 'Horizon Draw | FH' + game.number + ' Car Roller';
document.querySelector('[data-game-link="' + gameId + '"]').setAttribute('aria-current', 'page');
byId('game-label').textContent = 'FORZA HORIZON ' + game.number + ' / CHALLENGE ROLLER';
byId('roster-source').href = game.source;
byId('class-pool').hidden = !roster.some((car) => car[3]);
const classOf = (car) => car[3].split(' ').at(-1);
const carByName = new Map(roster.map((car) => [car[1], car]));
const classSelect = byId('class');
const players = byId('players');
const premium = byId('premium');
const raceToggle = byId('race-toggle');
const raceResult = byId('race-result');
const raceTypes = ['Road racing', 'Street racing', 'Dirt racing', 'Cross-country racing', 'Drag racing'];
let currentRace = null;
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
const roomApi = 'https://horizon-draw-fh6.tunedmackerel41897.chatgpt.site';
const roomStatus = byId('room-status');
const joinForm = byId('join-room');
const roomInput = byId('room-code');
const hostButton = byId('host-room');
const leaveButton = byId('leave-room');
const copyRoomButton = byId('copy-room');
const roomLinkWrap = byId('room-link-wrap');
const roomLink = byId('room-link');
let room;
let roomBusy = false;
let pollTimer;

function stored(storage, key, fallback) {
  try {
    return JSON.parse(window[storage].getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function save(storage, key, value) {
  try {
    window[storage].setItem(key, JSON.stringify(value));
  } catch {
    // Rooms and history still work for the current page.
  }
}

const historyKey = 'horizon-draw.recent-rolls' + (gameId === 'fh6' ? '' : '.' + gameId);
const savedHistory = stored('localStorage', historyKey, []);
let soloHistory = Array.isArray(savedHistory) ? savedHistory.slice(0, 5) : [];

for (const name of ['D', 'C', 'B', 'A', 'S1', 'S2', 'R', 'X']) {
  if (roster.some((car) => classOf(car) === name)) classSelect.add(new Option(name, name));
}

function pool() {
  return roster.filter((car) =>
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
  const watching = Boolean(room && !room.token);
  rollButton.disabled = rolling || roomBusy || watching || eligible < Number(players.value);
  rollButton.hidden = watching;
  document.querySelector('.setup').hidden = watching;
  names.hidden = watching || Number(players.value) === 1;
  leaveButton.disabled = rolling || roomBusy;
  hostButton.disabled = rolling || roomBusy;
  joinForm.querySelector('button').disabled = rolling || roomBusy;
  shareButton.disabled = rolling || !draws.length;
  shareButton.textContent = draws.length > 1 ? 'Copy lineup link' : 'Copy result link';
  for (const control of [players, classSelect, premium, raceToggle, ...names.querySelectorAll('input')]) {
    control.disabled = rolling;
  }
  const canReroll = !rolling && !roomBusy && rerollPool().length > 0;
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
  section.append(element('p', 'eyebrow', shared && !room ? 'SHARED DRAW · ' + draw.name : draw.name), title, details);
  if (!room || room.token) section.append(reroll);
  section.append(tread);
  return section;
}

function render(shared = false) {
  raceResult.hidden = !currentRace;
  raceResult.textContent = currentRace ? 'Race type · ' + currentRace : '';
  if (draws.length) lineup.replaceChildren(...draws.map((draw, index) => card(draw, index, shared)));
  else lineup.innerHTML = startMarkup;
  updateControls();
}

function lineupPayload(entries = draws) {
  return entries.map(({ name, car }) => [name, car[1]]);
}

function shareUrl() {
  const url = new URL(location.href);
  url.searchParams.delete('room');
  const params = new URLSearchParams({ lineup: JSON.stringify(lineupPayload()) });
  if (currentRace) params.set('race', currentRace);
  url.hash = params.toString();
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
  if (room) return;
  revision++;
  rolling = false;
  draws = readDraws();
  const linkedRace = new URLSearchParams(location.hash.slice(1)).get('race');
  currentRace = draws.length && raceTypes.includes(linkedRace) ? linkedRace : null;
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
  if (rolling || roomBusy || (room && !room.token)) return;
  const single = index !== undefined;
  const eligible = single ? rerollPool() : pool();
  const count = single ? 1 : Number(players.value);
  if (eligible.length < count) return;
  const ticket = ++revision;
  rolling = true;
  const available = eligible.slice();
  const pick = () => available.splice(randomIndex(available.length), 1)[0];
  const next = draws.slice();
  const nextRace = single ? currentRace : raceToggle.checked ? raceTypes[randomIndex(raceTypes.length)] : null;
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
  try {
    if (room) {
      const current = room;
      const result = await roomRequest('/rooms/' + current.code + '/rolls', {
        revision: current.revision, lineup: lineupPayload(next), reroll: single ? index : null, race: nextRace
      }, current.token);
      room = { ...result, token: current.token };
      draws = next;
      currentRace = nextRace;
    } else {
      draws = next;
      currentRace = nextRace;
      soloHistory = [{ lineup: lineupPayload(), reroll: single ? index : null, race: currentRace, at: Date.now() }, ...soloHistory].slice(0, 5);
      save('localStorage', historyKey, soloHistory);
      history.replaceState(null, '', shareUrl());
    }
  } catch (error) {
    rolling = false;
    render();
    feedback.textContent = error.message;
    return;
  }
  rolling = false;
  renderHistory();
  render();
  if (single) lineup.children[index].querySelector('.reroll').focus({ preventScroll: true });
  feedback.textContent = single ? draws[index].name + ' rolled ' + draws[index].car[1] + '.'
    : draws.map(({ name, car }) => name + ' rolled ' + car[1] + '.').join(' ') + (currentRace ? ' Race type: ' + currentRace + '.' : '');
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
  const matches = roster.filter((car) => car.join(' ').toLocaleLowerCase().includes(term));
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
function renderHistory() {
  const recent = room ? room.history : soloHistory;
  byId('history-empty').hidden = recent.length > 0;
  byId('history-empty').textContent = room ? 'This room has no rolls yet.' : 'Your recent rolls will appear here.';
  const rows = recent.map((entry) => {
    const row = element('li', '', '');
    const player = entry.lineup[entry.reroll]?.[0];
    const title = entry.reroll === null ? 'Roll' : 'Reroll · ' + player;
    const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(entry.at);
    const lineup = element('ul', '', '');
    for (const [name, car] of entry.lineup) lineup.append(element('li', '', name + ' · ' + car));
    const meta = [title, entry.race, time].filter(Boolean).join(' · ');
    row.append(element('strong', '', meta), lineup);
    return row;
  });
  byId('roll-history').replaceChildren(...rows);
}

async function roomRequest(path, payload, token) {
  let response;
  try {
    response = await fetch(roomApi + path, {
      method: payload === undefined ? 'GET' : 'POST',
      headers: {
        ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { 'X-Room-Host': token } : {})
      },
      body: payload === undefined ? undefined : JSON.stringify(payload),
      signal: AbortSignal.timeout(8000)
    });
  } catch {
    throw new Error('Could not reach the room server. Try again.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const error = new Error(data?.error || 'The room server could not complete the request.');
    error.status = response.status;
    throw error;
  }
  return data;
}

function applyRoomState(snapshot, token, updateHostNames) {
  room = { ...snapshot, token };
  const last = room.history[0];
  currentRace = raceTypes.includes(last?.race) ? last.race : null;
  draws = (last?.lineup || []).map(([name, car]) => ({ name, car: carByName.get(car) })).filter(({ car }) => car);
  if (updateHostNames && draws.length) {
    players.value = String(draws.length);
    draws.forEach(({ name }, index) => { names.children[index].querySelector('input').value = name; });
  }
  render();
  if (!draws.length) {
    lineup.querySelector('h2').textContent = 'Waiting for the first roll';
    lineup.querySelector('.details').textContent = token ? 'Invite your friends, then roll when you’re ready.' : 'The lineup will appear when the host rolls.';
  }
  renderHistory();
}

function roomInvite(code) {
  const url = new URL(location.href);
  url.searchParams.set('room', code);
  url.searchParams.set('game', gameId);
  url.hash = '';
  return url.href;
}

function showRoomStatus() {
  roomStatus.textContent = room.token ? 'Hosting room ' + room.code : 'Watching room ' + room.code;
}

async function refreshRoom() {
  if (!room) return;
  const current = room;
  if (!rolling) {
    try {
      const snapshot = await roomRequest('/rooms/' + current.code);
      if (room?.code !== current.code || room.token !== current.token) return;
      if (!rolling && snapshot.revision > room.revision) applyRoomState(snapshot, current.token, false);
      showRoomStatus();
    } catch (error) {
      if (room?.code !== current.code) return;
      if (error.status === 404) {
        roomStatus.textContent = error.message;
        return;
      }
      roomStatus.textContent = 'Reconnecting to room ' + current.code + '…';
    }
  }
  clearTimeout(pollTimer);
  if (room?.code === current.code) pollTimer = setTimeout(refreshRoom, 1800);
}

async function connectRoom(create, rawCode = '') {
  if (room || roomBusy || rolling) return;
  const code = rawCode.trim().replace('-', '').toUpperCase();
  if (!create && !/^[0-9A-HJKMNP-TV-Z]{8}$/.test(code)) {
    roomStatus.textContent = 'Enter the eight-character room code.';
    return;
  }
  roomBusy = true;
  updateControls();
  roomStatus.textContent = create ? 'Creating room…' : 'Joining room ' + code + '…';
  try {
    const snapshot = await (create ? roomRequest('/rooms', { game: gameId }) : roomRequest('/rooms/' + code));
    if (snapshot.game && snapshot.game !== gameId && Object.hasOwn(games, snapshot.game)) {
      const url = new URL(roomInvite(snapshot.code));
      url.searchParams.set('game', snapshot.game);
      location.assign(url.href);
      return;
    }
    const key = 'horizon-draw.host.' + snapshot.code;
    const token = snapshot.hostToken || stored('sessionStorage', key, null);
    if (create) save('sessionStorage', key, token);
    delete snapshot.hostToken;
    applyRoomState(snapshot, token, true);
    history.replaceState(null, '', roomInvite(snapshot.code));
    showRoomStatus();
    hostButton.hidden = true;
    joinForm.hidden = true;
    leaveButton.hidden = false;
    copyRoomButton.hidden = false;
    feedback.textContent = '';
    linkWrap.hidden = true;
    pollTimer = setTimeout(refreshRoom, 1800);
  } catch (error) {
    roomStatus.textContent = error.message;
  } finally {
    roomBusy = false;
    updateControls();
  }
}

hostButton.addEventListener('click', () => connectRoom(true));
joinForm.addEventListener('submit', (event) => {
  event.preventDefault();
  connectRoom(false, roomInput.value);
});
leaveButton.addEventListener('click', () => {
  clearTimeout(pollTimer);
  const url = new URL(location.href);
  url.searchParams.delete('room');
  history.replaceState(null, '', url.href);
  room = undefined;
  hostButton.hidden = false;
  joinForm.hidden = false;
  leaveButton.hidden = true;
  copyRoomButton.hidden = true;
  roomLinkWrap.hidden = true;
  roomStatus.textContent = 'Host a room or join with a code to watch the lineup update.';
  syncResult();
  renderHistory();
});
copyRoomButton.addEventListener('click', async () => {
  const current = room;
  const url = roomInvite(current.code);
  try {
    await navigator.clipboard.writeText(url);
    if (room?.code === current.code) roomStatus.textContent = 'Room link copied · ' + current.code;
  } catch {
    if (room?.code !== current.code) return;
    roomLink.value = url;
    roomLinkWrap.hidden = false;
    roomLink.focus();
    roomLink.select();
  }
});

window.addEventListener('hashchange', syncResult);
syncResult();
renderHistory();
const initialRoomCode = new URL(location.href).searchParams.get('room');
if (initialRoomCode) {
  roomInput.value = initialRoomCode;
  connectRoom(false, initialRoomCode);
}
