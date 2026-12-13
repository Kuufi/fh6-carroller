const byId = (id) => document.getElementById(id);
const classOf = (car) => car[3].split(' ').at(-1);
const classSelect = byId('class');
const rollButton = byId('roll');
const shareButton = byId('share');
const feedback = byId('feedback');
const linkWrap = byId('link-wrap');
const resultLink = byId('result-link');
let currentCar;

for (const name of ['D', 'C', 'B', 'A', 'S1', 'S2', 'R', 'X']) {
  if (cars.some((car) => classOf(car) === name)) classSelect.add(new Option(name, name));
}

function pool() {
  return classSelect.value ? cars.filter((car) => classOf(car) === classSelect.value) : cars;
}

function updatePool() {
  byId('count').textContent = pool().length + ' eligible';
}

function showCar(car, shared) {
  currentCar = car;
  byId('result-label').textContent = shared ? 'SHARED DRAW' : 'YOUR DRAW';
  byId('car').textContent = car[1];
  byId('details').textContent = [car[3], car[2], car[6] || car[5]].filter(Boolean).join(' · ');
  shareButton.disabled = false;
  feedback.textContent = '';
  linkWrap.hidden = true;
}

function shareUrl(car) {
  const url = new URL(location.href);
  url.hash = new URLSearchParams({ car: car[1] }).toString();
  return url.href;
}

function syncResult() {
  const name = new URLSearchParams(location.hash.slice(1)).get('car');
  const car = cars.find((entry) => entry[1] === name);
  if (car) {
    showCar(car, true);
    return;
  }
  currentCar = undefined;
  byId('result-label').textContent = 'THE DRAW';
  byId('car').textContent = 'Ready to roll';
  byId('details').textContent = 'Every car in the roster is eligible, including premium add-ons.';
  shareButton.disabled = true;
  linkWrap.hidden = true;
  feedback.textContent = name ? 'This result link does not match a car in the roster.' : '';
}

rollButton.addEventListener('click', () => {
  const eligible = pool();
  const car = eligible[Math.floor(Math.random() * eligible.length)];
  history.replaceState(null, '', shareUrl(car));
  showCar(car, false);
});

shareButton.addEventListener('click', async () => {
  const url = shareUrl(currentCar);
  try {
    await navigator.clipboard.writeText(url);
    feedback.textContent = 'Result link copied. Paste it into your group chat.';
  } catch {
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
classSelect.addEventListener('change', updatePool);
window.addEventListener('hashchange', syncResult);
updatePool();
syncResult();
