import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function setup() {
  const events = {}, nodes = {};
  const get = id => nodes[id] ??= {focus() {}, hidden: ['stop','panel'].includes(id)};
  const window = {
    dispatchEvent() {},
    addEventListener(name, fn) { events[name] = fn; }
  };
  const mediaDevices = {};
  const document = {...window, getElementById:get};
  vm.runInNewContext(readFileSync(new URL('./practice.js', import.meta.url), 'utf8'),
    {document, window, navigator:{mediaDevices}, Event, performance});
  const track = {stops:0, stop() { this.stops++; }};
  const stream = {getTracks:()=>[track], getVideoTracks:()=>[track]};
  get('preview').play = async () => {};
  get('practice').onclick();
  return {get, document, events, mediaDevices, track, stream, window};
}

test('denial permits retry, requests front video only and releases on hide', async () => {
  const {get, document, events, mediaDevices, track, stream} = setup();
  mediaDevices.getUserMedia = async () => { throw {name:'NotAllowedError'}; };
  await get('start').onclick();
  assert.match(get('message').textContent, /denied/);
  let options;
  mediaDevices.getUserMedia = async request => { options = request; return stream; };
  await get('start').onclick();
  assert.equal(options.audio, false);
  assert.equal(options.video.facingMode.exact, 'user');
  assert.equal(get('preview').srcObject, stream);
  document.hidden = true;
  events.visibilitychange();
  document.hidden = false;
  events.visibilitychange();
  assert.equal(track.stops, 1);
  assert.equal(get('preview').srcObject, null);
});

for (const action of ['stop','back','pagehide']) {
  test(action + ' cancels delayed acquisition without attaching frames', async () => {
    const {get, events, mediaDevices, stream, track} = setup();
    const pending = Promise.withResolvers();
    mediaDevices.getUserMedia = () => pending.promise;
    const ready = get('start').onclick();
    if (action === 'pagehide') events.pagehide();
    else get(action).onclick();
    pending.resolve(stream);
    await ready;
    assert.equal(track.stops, 1);
    assert.equal(get('preview').srcObject, null);
    assert.equal(get('start').disabled, false);
  });
}
