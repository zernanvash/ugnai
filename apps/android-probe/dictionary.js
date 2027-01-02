const el = id => document.getElementById(id);
const query = el('query'), category = el('category');
let words = [], selected, listTop = 0, lastButton;

function show(page) {
  for (const id of ['library','detail','watch']) el(id).hidden = id !== page;
  window.scrollTo(0, page === 'library' ? listTop : 0);
}

function openWord(word, button) {
  listTop = window.scrollY;
  lastButton = button;
  selected = word;
  el('word').textContent = word.english;
  el('translation').textContent = word.filipino;
  el('definition').textContent = word.definition;
  el('group').textContent = word.category;
  show('detail');
  el('word').focus();
}

function render() {
  const term = query.value.trim().toLowerCase().replace(/\s+/g, ' ');
  const rows = words.filter(word =>
    (!category.value || category.value === word.category) &&
    [word.english, word.filipino].some(label => label.toLowerCase().includes(term)));
  el('matches').textContent = rows.length
    ? rows.length + (rows.length === 1 ? ' sample entry' : ' sample entries')
    : 'No matches. Try another word or category.';
  el('reset').hidden = rows.length > 0;
  const entries = el('entries');
  entries.replaceChildren();
  for (const word of rows) {
    const button = document.createElement('button');
    button.className = 'entry';
    button.append(word.english);
    const translation = document.createElement('span');
    translation.lang = 'fil';
    translation.textContent = word.filipino;
    const group = document.createElement('small');
    group.textContent = word.category;
    button.append(translation, group);
    button.onclick = () => openWord(word, button);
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
  window.dispatchEvent(new Event('loadPlayer'));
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
