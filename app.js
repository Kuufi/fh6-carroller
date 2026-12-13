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
const scoreToggle = byId('score-toggle');
const freeToggle = byId('free-toggle');
const roomSettings = byId('room-settings');
const roomSettingsLabel = byId('room-settings-label');
const resetRoomButton = byId('reset-room');
const scorePanel = byId('scoreboard');
const scoreRows = byId('score-rows');
const scoreMessage = byId('score-message');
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
let standaloneSetup;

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
const emptyScore = { enabled: false, free: false, names: [], points: [], scored: false, used: [] };
const scoreKey = historyKey + '.score';
let soloScore = stored('localStorage', scoreKey, emptyScore);

function scoring() {
  return room ? room.scoring ?? emptyScore : soloScore;
}

function isCurrentLineup() {
  if (room) return true;
  return JSON.stringify(soloHistory[0]?.lineup) === JSON.stringify(lineupPayload());
}

function freeAvailable(index) {
  const score = scoring();
  const low = Math.min(...score.points);
  return isCurrentLineup() && score.enabled && score.free && !score.scored &&
    score.points[index] === low && low < Math.max(...score.points) && !score.used.includes(index);
}

function saveSoloScore(score) {
  soloScore = score;
  save('localStorage', scoreKey, score);
}

function restoreScoreNames() {
  const { enabled, names: locked } = scoring();
  if (!enabled || !locked.length) return;
  players.value = String(locked.length);
  locked.forEach((name, index) => { names.children[index].querySelector('input').value = name; });
  updateNames();
}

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
  roomSettings.hidden = watching;
  roomSettingsLabel.hidden = !room?.token;
  byId('room-reset-actions').hidden = !room?.token;
  resetRoomButton.disabled = rolling || roomBusy || !room?.history.length;
  names.hidden = watching || Number(players.value) === 1;
  leaveButton.disabled = rolling || roomBusy;
  hostButton.disabled = rolling || roomBusy;
  joinForm.querySelector('button').disabled = rolling || roomBusy;
  shareButton.disabled = rolling || !draws.length;
  shareButton.textContent = draws.length > 1 ? 'Copy lineup link' : 'Copy result link';
  const locked = scoring().enabled && scoring().names.length > 0;
  for (const control of [classSelect, premium, raceToggle, scoreToggle, freeToggle]) {
    control.disabled = rolling || roomBusy;
  }
  for (const control of [players, ...names.querySelectorAll('input')]) {
    control.disabled = rolling || roomBusy || locked;
  }
  updateScoreControls();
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

function piBadge(car) {
  const carClass = classOf(car);
  const rating = car[3].split(' ')[0];
  const badge = element('span', 'pi-badge', '');
  badge.dataset.class = carClass;
  badge.setAttribute('role', 'img');
  badge.setAttribute('aria-label', 'Stock class ' + carClass + ', performance index ' + rating);
  badge.append(element('span', 'pi-class', carClass), element('span', 'pi-rating', rating));
  return badge;
}

function card(draw, index, shared) {
  const section = element('div', 'result', '');
  const title = element('h2', '', draw.car[1]);
  const specs = element('div', 'car-specs', '');
  const badgeSlot = element('div', 'car-pi', '');
  badgeSlot.append(piBadge(draw.car));
  const details = element('p', 'details', [draw.car[2], draw.car[6] || draw.car[5]].filter(Boolean).join(' · '));
  specs.append(badgeSlot, details);
  const tread = element('div', 'tread', '');
  tread.setAttribute('aria-hidden', 'true');
  const reroll = element('button', 'reroll', scoring().enabled && scoring().free ? 'Replace unavailable car' : 'Reroll');
  reroll.type = 'button';
  reroll.setAttribute('aria-label', 'Reroll car for ' + draw.name);
  reroll.addEventListener('click', () => roll(index));
  const freeReroll = element('button', 'reroll free-reroll', 'Free reroll');
  freeReroll.type = 'button';
  freeReroll.setAttribute('aria-label', 'Free reroll for ' + draw.name);
  freeReroll.addEventListener('click', () => roll(index, true));
  section.append(element('p', 'eyebrow', shared && !room ? 'SHARED DRAW · ' + draw.name : draw.name), title, specs);
  if (!room || room.token) {
    section.append(reroll);
    if (freeAvailable(index)) section.append(freeReroll);
  }
  section.append(tread);
  return section;
}

function render(shared = false) {
  raceResult.classList.remove('race-spinning');
  raceResult.removeAttribute('aria-hidden');
  raceResult.hidden = !currentRace;
  raceResult.textContent = currentRace ? 'Race type · ' + currentRace : '';
  if (draws.length) lineup.replaceChildren(...draws.map((draw, index) => card(draw, index, shared)));
  else lineup.innerHTML = startMarkup;
  renderScore();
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
  restoreScoreNames();
  updateNames();
  render(true);
  linkWrap.hidden = true;
  feedback.textContent = location.hash && !draws.length ? 'This result link does not match the roster.' : '';
}

function randomIndex(length) {
  return Math.floor(Math.random() * length);
}

function drawRace() {
  return Math.random() < 0.01 ? raceTypes.at(-1) : raceTypes[randomIndex(raceTypes.length - 1)];
}

async function animate(indices, eligible, ticket, spinRace) {
  if (reduceMotion.matches) return;
  if (spinRace) {
    raceResult.hidden = false;
    raceResult.classList.add('race-spinning');
    raceResult.setAttribute('aria-hidden', 'true');
  }
  const cards = indices.map((index) => lineup.children[index]);
  cards.forEach((card) => {
    card.classList.add('rolling');
    card.querySelector('h2').setAttribute('aria-hidden', 'true');
    card.querySelector('.car-pi').setAttribute('aria-hidden', 'true');
    card.querySelector('.details').textContent = 'Rolling…';
  });
  for (let frame = 0; frame < 9 && ticket === revision; frame++) {
    if (spinRace) raceResult.textContent = 'Race type · ' + raceTypes[frame % (raceTypes.length - 1)];
    for (const card of cards) {
      const preview = eligible[randomIndex(eligible.length)];
      card.querySelector('h2').textContent = preview[1];
      card.querySelector('.car-pi').replaceChildren(piBadge(preview));
    }
    await new Promise((resolve) => setTimeout(resolve, 55 + frame * frame * 2));
  }
}

async function roll(index, free = false) {
  if (rolling || roomBusy || (room && !room.token) || (free && !freeAvailable(index))) return;
  const single = index !== undefined;
  const eligible = single ? rerollPool() : pool();
  const count = single ? 1 : Number(players.value);
  if (eligible.length < count) return;
  const ticket = ++revision;
  rolling = true;
  const available = eligible.slice();
  const pick = () => available.splice(randomIndex(available.length), 1)[0];
  const next = draws.slice();
  const nextRace = single ? currentRace : raceToggle.checked ? drawRace() : null;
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
  await animate(single ? [index] : next.map((_, slot) => slot), eligible, ticket, !single && Boolean(nextRace));
  if (ticket !== revision) return;
  try {
    if (room) {
      const current = room;
      const result = await roomRequest('/rooms/' + current.code + '/rolls', {
        revision: current.revision, lineup: lineupPayload(next), reroll: single ? index : null, race: nextRace, free
      }, current.token);
      room = { ...result, token: current.token };
      draws = next;
      currentRace = nextRace;
    } else {
      draws = next;
      currentRace = nextRace;
      soloHistory = [{ lineup: lineupPayload(), reroll: single ? index : null, race: currentRace, free, at: Date.now() }, ...soloHistory].slice(0, 5);
      save('localStorage', historyKey, soloHistory);
      if (!single) {
        const changed = soloScore.names.length && (soloScore.names.length !== draws.length ||
          soloScore.names.some((name, slot) => name !== draws[slot].name));
        const score = changed ? { ...emptyScore, enabled: soloScore.enabled, free: soloScore.free } : soloScore;
        saveSoloScore({ ...score, scored: false, used: [] });
      }
      if (free) saveSoloScore({ ...soloScore, used: [...soloScore.used, index] });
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
    const info = element('div', 'roster-specs', '');
    name.textContent = car[1];
    info.append(piBadge(car));
    if (car[6]) info.append(element('span', 'roster-addon', car[6]));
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
    const title = entry.reroll === null ? 'Roll' : (entry.free ? 'Free reroll · ' : 'Reroll · ') + player;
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
  if (updateHostNames && token && draws.length) {
    players.value = String(draws.length);
    draws.forEach(({ name }, index) => { names.children[index].querySelector('input').value = name; });
  }
  if (updateHostNames && token) restoreRoomSettings();
  restoreScoreNames();
  if (updateHostNames && token) updateNames();
  render();
  if (!draws.length) {
    lineup.querySelector('h2').textContent = 'Waiting for the first roll';
    lineup.querySelector('.details').textContent = token ? 'Invite your friends, then roll when you’re ready.' : 'The lineup will appear when the host rolls.';
  }
  renderHistory();
}

function roomSettingsKey() {
  return 'horizon-draw.setup.' + room.code;
}

function readSetup() {
  return {
    open: roomSettings.open,
    players: players.value,
    names: Array.from(names.querySelectorAll('input'), (input) => input.value),
    stockClass: classSelect.value,
    includePremium: premium.checked,
    rollRace: raceToggle.checked
  };
}

function rememberRoomSettings() {
  if (room?.token) save('sessionStorage', roomSettingsKey(), readSetup());
}

function restoreRoomSettings() {
  const saved = stored('sessionStorage', roomSettingsKey(), null);
  roomSettings.open = saved?.open !== false;
  if (saved) applySetup(saved);
}

function applySetup(saved) {
  if (Array.from(classSelect.options).some(({ value }) => value === saved.stockClass)) {
    classSelect.value = saved.stockClass;
  }
  premium.checked = saved.includePremium !== false;
  raceToggle.checked = saved.rollRace === true;
  if (scoring().enabled && scoring().names.length) return;
  if (['1', '2', '3', '4'].includes(saved.players)) players.value = saved.players;
  if (Array.isArray(saved.names)) {
    Array.from(names.querySelectorAll('input')).forEach((input, index) => {
      if (typeof saved.names[index] === 'string') input.value = saved.names[index].slice(0, 32);
    });
  }
}

roomSettings.addEventListener('toggle', rememberRoomSettings);
roomSettings.addEventListener('input', rememberRoomSettings);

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
      if (!rolling && !roomBusy && snapshot.revision > room.revision) applyRoomState(snapshot, current.token, false);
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
  if (!create && !/^(?:[A-Z]{4}|[0-9A-HJKMNP-TV-Z]{8})$/.test(code)) {
    roomStatus.textContent = 'Enter the four-letter room code.';
    return;
  }
  roomBusy = true;
  updateControls();
  roomStatus.textContent = create ? 'Creating room…' : 'Joining room ' + code + '…';
  try {
    const snapshot = await (create ? roomRequest('/rooms', { game: gameId, shortCode: true }) : roomRequest('/rooms/' + code));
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
    standaloneSetup = readSetup();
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

resetRoomButton.addEventListener('click', async () => {
  const current = room;
  if (!current?.token || roomBusy || rolling || !current.history.length) return;
  if (!window.confirm('Clear this room’s current lineup, roll history, and scores?')) return;
  roomBusy = true;
  updateControls();
  try {
    const snapshot = await roomRequest('/rooms/' + current.code + '/score', {
      revision: current.revision, type: 'reset-room'
    }, current.token);
    applyRoomState(snapshot, current.token, false);
    linkWrap.hidden = true;
    scoreMessage.textContent = '';
    feedback.textContent = 'Room reset. Roll when you’re ready.';
  } catch (error) {
    feedback.textContent = error.message;
  } finally {
    roomBusy = false;
    updateControls();
  }
});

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
  roomSettings.open = true;
  if (standaloneSetup) applySetup(standaloneSetup);
  scoreMessage.textContent = '';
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

function canRecordScore() {
  const score = scoring();
  return score.enabled && !score.scored && draws.length >= 2 && isCurrentLineup() &&
    (!score.names.length || score.names.every((name, slot) => name === draws[slot]?.name));
}

function updateScoreControls() {
  const busy = rolling || roomBusy;
  const watching = Boolean(room && !room.token);
  const score = scoring();
  scoreToggle.checked = score.enabled;
  freeToggle.checked = score.free;
  scorePanel.hidden = !score.enabled;
  byId('free-setting').hidden = watching || !score.enabled;
  byId('save-score').hidden = watching || !canRecordScore();
  byId('save-score').disabled = busy;
  byId('reset-score').hidden = watching;
  byId('reset-score').disabled = busy || !score.names.length;
  for (const select of scoreRows.querySelectorAll('select')) select.disabled = busy;
}

function renderScore() {
  const score = scoring();
  const playersToShow = score.names.length ? score.names : draws.map(({ name }) => name);
  const editing = !(room && !room.token) && canRecordScore();
  const count = draws.length;
  const hint = byId('score-hint');
  if (score.scored) hint.textContent = 'Finish recorded. Roll a new lineup for the next round.';
  else if (count < 2) hint.textContent = 'Roll cars for at least two players to record a finish.';
  else if (editing) hint.textContent = 'Choose each finishing position. Points by place: ' +
    Array.from({ length: count }, (_, index) => count - 1 - index).join(', ') + '.';
  else hint.textContent = score.free ? 'Players tied for last get one free reroll per lineup when they trail the leader.' : '';
  scoreRows.replaceChildren(...playersToShow.map((name, slot) => {
    const row = element('div', 'score-row', '');
    row.append(element('strong', '', name), element('span', '', (score.points[slot] ?? 0) + ' pts'));
    if (editing) {
      const field = document.createElement('select');
      field.setAttribute('aria-label', 'Finish position for ' + name);
      field.add(new Option('Place', ''));
      for (let position = 1; position <= count; position++) field.add(new Option(String(position), String(position)));
      row.append(field);
    }
    return row;
  }));
}

async function scoreAction(action) {
  if (rolling || roomBusy || (room && !room.token)) return;
  roomBusy = true;
  updateControls();
  scoreMessage.textContent = '';
  try {
    if (room) {
      const current = room;
      const result = await roomRequest('/rooms/' + current.code + '/score', {
        revision: current.revision, ...action
      }, current.token);
      room = { ...result, token: current.token };
    } else {
      const score = scoring();
      if (action.type === 'settings') saveSoloScore({ ...score, enabled: action.enabled, free: action.free });
      else if (action.type === 'reset') saveSoloScore({ ...emptyScore, enabled: score.enabled, free: score.free });
      else {
        const points = draws.map((_, slot) => (score.points[slot] ?? 0) + draws.length - 1 - action.order.indexOf(slot));
        saveSoloScore({ ...score, names: draws.map(({ name }) => name), points, scored: true });
      }
    }
    restoreScoreNames();
    if (action.type === 'finish') scoreMessage.textContent = 'Points added.';
    if (action.type === 'reset') scoreMessage.textContent = 'Scores reset.';
  } catch (error) {
    scoreMessage.textContent = error.message;
  } finally {
    roomBusy = false;
    render();
  }
}

function changeScoreSettings() {
  scoreAction({ type: 'settings', enabled: scoreToggle.checked, free: freeToggle.checked });
}

scoreToggle.addEventListener('change', changeScoreSettings);
freeToggle.addEventListener('change', changeScoreSettings);
byId('save-score').addEventListener('click', () => {
  if (!canRecordScore()) return;
  const positions = Array.from(scoreRows.querySelectorAll('select'), (select) => Number(select.value));
  if (positions.includes(0) || new Set(positions).size !== draws.length) {
    scoreMessage.textContent = 'Choose a different finish position for each player.';
    return;
  }
  const order = Array.from({ length: draws.length }, (_, place) => positions.indexOf(place + 1));
  scoreAction({ type: 'finish', order });
});
byId('reset-score').addEventListener('click', () => {
  if (window.confirm('Reset all player scores?')) scoreAction({ type: 'reset' });
});

window.addEventListener('hashchange', syncResult);
syncResult();
renderHistory();
const initialRoomCode = new URL(location.href).searchParams.get('room');
if (initialRoomCode) {
  roomInput.value = initialRoomCode;
  connectRoom(false, initialRoomCode);
}
