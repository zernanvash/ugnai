import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function setup(extra = {}) {
  const events = {}, nodes = {};
  const get = id => nodes[id] ??= {focus() {}, hidden: ['stop','panel'].includes(id)};
  const window = {
    dispatchEvent() {},
    addEventListener(name, fn) { events[name] = fn; }
  };
  const mediaDevices = {};
  const document = {...window, getElementById:get};
  vm.runInNewContext(readFileSync(new URL('./practice.js', import.meta.url), 'utf8'),
    {document, window, navigator:{mediaDevices}, Event, performance, ...extra});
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

test('mirrored overlay uses intrinsic axes, one worker frame and no late draws', async () => {
  let worker, callback, sent = 0, terminated = false, lastTime;
  const dots = [];
  let now = 0;
  const {get, mediaDevices, stream} = setup({
    performance: {now:() => now},
    Worker: class {
      constructor(url, options) {
        assert.equal(options.name, 'GPU1');
        worker = this;
      }
      postMessage({time}) { sent++; lastTime = time; }
      terminate() { terminated = true; }
    },
    createImageBitmap: async () => ({})
  });
  mediaDevices.getUserMedia = async () => stream;
  get('limit').value = '1';
  Object.assign(get('preview'), {
    videoWidth:480, videoHeight:640,
    requestVideoFrameCallback(fn) { callback = fn; return 1; },
    cancelVideoFrameCallback() { callback = null; }
  });
  get('overlay').getContext = () => ({
    clearRect() {}, beginPath() {}, arc(x,y) { dots.push([x,y]); }, fill() {}, stroke() {}
  });
  await get('start').onclick();
  worker.onmessage({data:{ready:true}});
  async function frame(mediaTime) {
    const fn = callback;
    callback = null;
    await fn(0, {mediaTime});
  }
  await frame(1);
  assert.equal(typeof callback, 'function');
  now = 500;
  const result = {data:{points:[[{x:.25,y:.5}]], latency:30, handedness:[.91]}};
  worker.onmessage(result);
  assert.deepEqual(dots, [[120,320]]);
  assert.equal(get('fps').textContent, '2.0');
  assert.equal(get('inference').textContent, 30);
  assert.equal(get('delay').textContent, 500);
  assert.match(get('message').textContent, /in view/);
  await frame(1);
  await frame(1.03);
  assert.equal(sent, 1);
  await frame(1.1);
  assert.equal(sent, 2);
  await frame(1.2);
  await frame(1.3);
  assert.equal(sent, 2);
  result.data.points[0][0].x = .01;
  worker.onmessage(result);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sent, 3);
  assert.equal(lastTime, 1300);
  assert.match(get('message').textContent, /center/);
  get('stop').onclick();
  worker.onmessage(result);
  assert.equal(dots.length, 2);
  assert.equal(terminated, true);
  assert.equal(callback, null);
});

test('GPU failure retries the original local worker on CPU without reopening camera', async () => {
  const workers = [];
  const {get, mediaDevices, stream, track} = setup({
    Worker: class {
      constructor(url, options) {
        workers.push({url, name:options.name, worker:this});
      }
      terminate() { this.closed = true; }
    }
  });
  let opens = 0;
  mediaDevices.getUserMedia = async () => { opens++; return stream; };
  get('overlay').getContext = () => ({});
  await get('start').onclick();
  workers[0].worker.onmessage({data:{failure:'Error'}});
  assert.equal(workers[0].worker.closed, true);
  assert.deepEqual(workers.map(w => [w.url,w.name]), [
    ['./hands.js','GPU2'], ['./hands.js','CPU2']
  ]);
  assert.equal(opens, 1);
  assert.equal(track.stops, 0);
  get('stop').onclick();
  assert.equal(workers[1].worker.closed, true);
  assert.equal(track.stops, 1);
});

async function trackingSession(guided = false) {
  let worker, callback, now = 0;
  const {get, mediaDevices, stream, track} = setup({
    performance:{now:() => now},
    Worker:class {
      constructor() { worker = this; }
      postMessage() {}
      terminate() {}
    },
    createImageBitmap:async () => ({})
  });
  mediaDevices.getUserMedia = async () => stream;
  get('limit').value = '2';
  get('guided').checked = guided;
  Object.assign(get('preview'), {
    videoWidth:640, videoHeight:480,
    requestVideoFrameCallback(fn) { callback = fn; return 1; },
    cancelVideoFrameCallback() {}
  });
  get('overlay').getContext = () => ({
    clearRect() {}, beginPath() {}, arc() {}, fill() {}, stroke() {}
  });
  await get('start').onclick();
  worker.onmessage({data:{ready:true}});
  async function frame(n, x=.5, gap=100, y=.5) {
    await callback(now, {mediaTime:now/1000});
    now += gap;
    const points = Array(n).fill(Array(21).fill({x,y}));
    worker.onmessage({data:{points,latency:80,handedness:[]}});
  }
  return {frame, get, track};
}

test('two-hand mode distinguishes partial detections and includes final short window', async () => {
  const {get, frame} = await trackingSession();
  for (const n of [0,1,2,2]) {
    await frame(n);
    if (n === 1) assert.match(get('message').textContent, /other hand/);
  }
  get('stop').onclick();
  assert.match(get('engine').textContent, /2\/4 both hands/);
  assert.match(get('stats').textContent, /No hands 1 . One hand 1 . Both hands 2/);
  assert.equal(get('fps').textContent, '10.0');
  assert.equal(get('inference').textContent, 80);
  assert.equal(get('delay').textContent, 100);
});

test('guided framing resets for partial, edge, invalid and sparse frames and stops after two seconds', async () => {
  const {frame, get, track} = await trackingSession(true);
  for (const interrupt of [[1],[0],[2,.01],[2,NaN],[2,.5,900]]) {
    for (let i=0;i<12;i++) await frame(2);
    await frame(...interrupt);
    assert.equal(track.stops, 0);
  }
  for (let i=0;i<20;i++) await frame(2);
  assert.equal(track.stops, 0);
  await frame(2);
  assert.equal(track.stops, 1);
  assert.match(get('message').textContent, /Framing complete/);
  assert.equal(get('preview').srcObject, null);
  assert.equal(get('start').hidden, false);
});

test('free preview stays active after two seconds', async () => {
  const {frame, track, get} = await trackingSession();
  for (let i=0;i<25;i++) await frame(2);
  assert.equal(track.stops, 0);
  get('stop').onclick();
  assert.equal(track.stops, 1);
});

test('guided mode releases the camera if tracking cannot initialize', async () => {
  const {get, mediaDevices, stream, track} = setup();
  get('guided').checked = true;
  mediaDevices.getUserMedia = async () => stream;
  await get('start').onclick();
  assert.equal(track.stops, 1);
  assert.equal(get('preview').srcObject, null);
  assert.match(get('message').textContent, /Tracking unavailable/);
});

test('mirrored guidance points inward and announces halfway once per hold', async () => {
  const {get, frame} = await trackingSession(true);
  await frame(0);
  assert.match(get('message').textContent, /both hands/);
  for (const [x,y,direction] of [[.01,.5,'left'],[.98,.5,'right'],[.5,.01,'down'],[.5,.98,'up']]) {
    await frame(2,x,100,y);
    assert.equal(get('message').textContent, 'Move ' + direction + ' toward the center.');
  }
  for (let i=0;i<12;i++) await frame(2);
  assert.equal(get('message').textContent, 'One second left.');
  await frame(1);
  assert.equal(get('hold').value, 0);
  get('stop').onclick();
});
