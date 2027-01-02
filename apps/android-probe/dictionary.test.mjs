import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';

const db = new DatabaseSync(':memory:');
for (const file of ['001.sql', 'demo.sql']) {
  db.exec(readFileSync(new URL('../web/db/' + file, import.meta.url), 'utf8'));
}
const words = db.prepare('SELECT english, filipino, definition, category FROM concept_versions WHERE displayed = 1').all();
db.close();

async function open(ok = true, data = words) {
  const nodes = {};
  function element() {
    return {
      hidden:true, value:'', children:[],
      append(...items) { this.children.push(...items); },
      replaceChildren() { this.children = []; },
      add(item) { this.append(item); },
      focus() {}
    };
  }
  const get = id => nodes[id] ??= element();
  get('library').hidden = false;
  const events = [];
  const window = {
    scrollTo(x,y) { this.scrollY = y; },
    dispatchEvent(event) { events.push(event.type); this.word = event.word; }
  };
  await vm.runInNewContext(readFileSync(new URL('./dictionary.js', import.meta.url),'utf8'), {
    window, Event, document:{getElementById:get, createElement:element},
    Option:class { constructor(label) { this.label = label; } },
    fetch:async () => ({ok, json:async () => data})
  });
  return {get, window, events, rows:get('entries')};
}

test('guest lookup combines categories and both languages, including reset', async () => {
  const {get, rows, events} = await open();
  assert.equal(rows.children.length, 53);
  assert.equal(get('category').children.length, 17);
  get('query').value = '  tUBig ';
  get('query').oninput();
  assert.equal(rows.children.length, 1);
  assert.equal(rows.children[0].children[0], 'Water');
  get('category').value = 'Greetings';
  get('category').onchange();
  assert.equal(rows.children.length, 0);
  assert.equal(get('reset').hidden, false);
  get('reset').onclick();
  assert.equal(rows.children.length, 53);
  assert.deepEqual(events, []);
});

test('distinct Light meanings survive a round trip through the lab', async () => {
  const {get, rows, window, events} = await open();
  get('query').value = 'light';
  get('query').oninput();
  assert.equal(rows.children.length, 2);
  const meanings = new Map();
  for (const button of rows.children) {
    button.onclick();
    meanings.set(get('translation').textContent, get('definition').textContent);
    get('exercise').onclick();
    assert.equal(events.at(-1), 'loadPlayer');
    assert.equal(window.probeBack(), true);
    assert.equal(get('detail').hidden, false);
    assert.equal(window.probeBack(), true);
    assert.equal(get('library').hidden, false);
    assert.equal(get('query').value, 'light');
  }
  assert.match(meanings.get('Liwanag'), /Brightness/);
  assert.match(meanings.get('Magaan'), /weight/);
  assert.equal(window.probeBack(), false);
});

test('missing local data leaves the engineering lab accessible', async () => {
  const {get, window} = await open(false);
  assert.match(get('matches').textContent, /unavailable/);
  get('lab').onclick();
  assert.equal(get('watch').hidden, false);
  window.probeBack();
  assert.equal(get('library').hidden, false);
});

test('previous and next stay in filtered results and restore the active row', async () => {
  const {get, rows, window} = await open();
  get('category').value = 'Greetings';
  get('category').onchange();
  assert.equal(get('reset').hidden, false);
  assert.equal(rows.children.length, 3);
  rows.children[0].onclick();
  assert.equal(get('previous').disabled, true);
  get('next').onclick();
  assert.equal(get('position').textContent, '2 of 3');
  get('next').onclick();
  assert.equal(get('next').disabled, true);
  get('previous').onclick();
  assert.equal(get('word').textContent, rows.children[1].children[0]);
  let focused = false;
  rows.children[1].focus = () => { focused = true; };
  window.probeBack();
  assert.equal(focused, true);
  assert.equal(get('category').value, 'Greetings');
  get('reset').onclick();
  assert.equal(get('reset').hidden, true);
});

test('lab never inherits a previous word demonstration', async () => {
  const demo = {file:'pose-test.json', credit:'Generated', variant:'Synthetic'};
  const {get, rows, window} = await open(true, [{...words[0],demo}, words[1]]);
  rows.children[0].onclick();
  assert.equal(get('exercise').textContent, 'Watch Habi');
  get('exercise').onclick();
  assert.equal(window.word.demo,demo);
  window.probeBack();
  window.probeBack();
  rows.children[1].onclick();
  assert.match(get('unavailable').textContent, /No approved/);
  get('exercise').onclick();
  assert.equal(window.word,null);
});

test('exact words precede prefixes and substrings in either language', async () => {
  const labels = ['red light','lighter','light','sunlight'];
  for (const language of ['english','filipino']) {
    const data = labels.map(label => ({english:'other',filipino:'other',category:'Example',[language]:label}));
    const {get, rows} = await open(true, data);
    get('query').value = ' LIGHT ';
    get('query').oninput();
    assert.deepEqual(rows.children.map(row => language === 'english' ? row.children[0] :
      row.children[1].textContent), ['light','lighter','red light','sunlight']);
  }
});
