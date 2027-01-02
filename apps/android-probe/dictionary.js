const el = id => document.getElementById(id);
const query = el('query'), category = el('category');
let words = [], rows = [], selected, listTop = 0, lastButton;

function show(page) {
  for (const id of ['library','detail','watch']) el(id).hidden = id !== page;
  window.scrollTo(0, page === 'library' ? listTop : 0);
}

function openWord(index) {
  if (!rows[index]) return;
  if (!selected) listTop = window.scrollY;
  const word = rows[index];
  lastButton = el('entries').children[index];
  selected = word;
  el('position').textContent = (index + 1) + ' of ' + rows.length;
  el('previous').disabled = index === 0;
  el('next').disabled = index === rows.length - 1;
  el('previous').onclick = () => openWord(index - 1);
  el('next').onclick = () => openWord(index + 1);
  el('word').textContent = word.english;
  el('translation').textContent = word.filipino;
  el('definition').textContent = word.definition;
  el('group').textContent = word.category;
  el('exercise').textContent = word.demo ? 'Watch Habi' : 'Open Habi movement test';
  el('unavailable').textContent = word.demo
    ? word.demo.variant + ' / ' + word.demo.credit
    : 'Sample entry. No approved sign demonstration is available for this word.';
  el('testNote').hidden = Boolean(word.demo);
  show('detail');
  el('word').focus({preventScroll:true});
}

function render() {
  const term = query.value.trim().toLowerCase().replace(/\s+/g, ' ');
  rows = words.filter(word =>
    (!category.value || category.value === word.category) &&
    [word.english, word.filipino].some(label => label.toLowerCase().includes(term)));
  if (term) {
    const rank = word => Math.min(...[word.english, word.filipino].map(label => {
      const value = label.toLowerCase();
      return value === term ? 0 : value.startsWith(term) ? 1 : 2;
    }));
    rows.sort((a,b) => rank(a) - rank(b));
  }
  el('matches').textContent = rows.length
    ? rows.length + (rows.length === 1 ? ' sample entry' : ' sample entries')
    : 'No matches. Try another word or category.';
  el('reset').hidden = !term && !category.value;
  const entries = el('entries');
  entries.replaceChildren();
  for (const [index, word] of rows.entries()) {
    const button = document.createElement('button');
    button.className = 'entry';
    button.append(word.english);
    const translation = document.createElement('span');
    translation.lang = 'fil';
    translation.textContent = word.filipino;
    const group = document.createElement('small');
    group.textContent = word.category;
    group.hidden = Boolean(category.value);
    button.append(translation, group);
    button.onclick = () => openWord(index);
    entries.append(button);
  }
  window.scrollTo(0,0);
}

function openLab() {
  if (!selected) {
    listTop = window.scrollY;
    lastButton = el('lab');
  }
  show('watch');
  el('leaveLab').focus();
  const event = new Event('loadPlayer');
  event.word = selected?.demo ? selected : null;
  window.dispatchEvent(event);
}

window.probeBack = () => {
  if (!el('panel').hidden) el('back').click();
  else if (!el('watch').hidden && selected) {
    window.dispatchEvent(new Event('leaveLab'));
    show('detail');
    el('exercise').focus();
  } else if (el('library').hidden) {
    window.dispatchEvent(new Event('leaveLab'));
    selected = null;
    show('library');
    lastButton.focus({preventScroll:true});
    const top = lastButton.getBoundingClientRect?.().top;
    if (top < el('filters').getBoundingClientRect?.().bottom || top > window.innerHeight - 70) {
      lastButton.scrollIntoView({block:'center'});
    }
  } else return false;
  return true;
};

el('lab').onclick = el('exercise').onclick = openLab;
el('returnList').onclick = el('leaveLab').onclick = window.probeBack;
el('reset').onclick = () => {
  query.value = category.value = '';
  render();
  query.focus();
};

async function load() {
  try {
    const response = await fetch('./words.json');
    if (!response.ok) throw Error('Missing dictionary');
    words = await response.json();
    for (const label of [...new Set(words.map(word => word.category))].sort()) {
      category.add(new Option(label, label));
    }
    query.oninput = category.onchange = render;
    render();
  } catch {
    el('matches').textContent = 'Sample dictionary unavailable. Habi lab is still available.';
  }
}
load();
