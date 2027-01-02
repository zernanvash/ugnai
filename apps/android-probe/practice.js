const el = id => document.getElementById(id);
const video = el('preview'), start = el('start'), stop = el('stop');
const message = el('message');
const release = stream => stream?.getTracks().forEach(track => track.stop());
let generation = 0;
let opening = false;
let dispose = () => {};

function track(session, cameraMs, engine = el('mode').value || 'GPU') {
  const canvas = el('overlay'), ctx = canvas.getContext('2d');
  const limit = el('limit').value === '1' ? 1 : 2;
  const guided = el('guided').checked;
  let centeredSince = null, previous = null;
  const worker = new Worker('./hands.js', {name:engine + limit});
  const before = performance.now();
  let busy = false, latest = -Infinity;
  let callback, last = -Infinity, since, count = 0, modelMs;
  const coverage = [0, 0, 0];
  let totalInference = 0, totalDelay = 0, completedAt, lastConfidence;
  let closed = false, sampledAt, windowStart, samples = 0, inference = 0, delay = 0;
  el('engine').textContent = engine + ' / Starting...';
  function report(final) {
    const n = final ? count : samples;
    const elapsed = completedAt - (final ? since : windowStart);
    el('fps').textContent = (n*1000/elapsed).toFixed(1);
    el('inference').textContent = Math.round((final ? totalInference : inference)/n);
    el('delay').textContent = Math.round((final ? totalDelay : delay)/n);
    const target = limit === 2 ? 'both hands' : 'one hand';
    el('engine').textContent = engine + ' ' + limit + 'H / ' +
      (count*1000/(completedAt-since)).toFixed(1) + ' FPS avg / ' +
      coverage[limit] + '/' + count + ' ' + target;
    el('stats').textContent = 'No hands ' + coverage[0] + ' / One hand ' + coverage[1] +
      (limit === 2 ? ' / Both hands ' + coverage[2] : '') +
      ' / Camera ' + cameraMs + ' ms / model ' + modelMs +
      ' ms / ' + video.videoWidth + 'x' + video.videoHeight +
      ' / handedness confidence ' + (lastConfidence.map(v => v.toFixed(2)).join(', ') || 'n/a');
  }
  dispose = () => {
    if (closed) return;
    closed = true;
    worker.terminate();
    if (callback != null) video.cancelVideoFrameCallback(callback);
    canvas.width = 0;
    if (count) report(true);
    else el('engine').textContent = 'No completed frames';
  };
  function fail(reason) {
    if (closed) return;
    dispose();
    if (engine === 'GPU') {
      message.textContent = 'Switching to CPU...';
      return track(session, cameraMs, 'CPU');
    }
    if (guided) return finish('Tracking unavailable. Camera off. Retry or use free preview.');
    message.textContent = 'Hand tracking unavailable. Preview only.';
    el('engine').textContent = 'Tracking failed / details';
    el('stats').textContent = reason || 'Worker failed to load';
  }
  worker.onerror = e => fail(e.message);
  const next = () => { callback = video.requestVideoFrameCallback(frame); };
  async function frame(now, metadata) {
    if (closed) return;
    next();
    latest = metadata.mediaTime * 1000;
    return submit();
  }
  async function submit() {
    // Sample only the newest available frame when inference becomes idle.
    if (closed || busy || latest - last < 32) return;
    busy = true;
    const time = last = latest;
    sampledAt = performance.now();
    try {
      const bitmap = await createImageBitmap(video);
      if (closed || session !== generation) return bitmap.close();
      worker.postMessage({bitmap, time}, [bitmap]);
    } catch (error) { fail(error.name); }
  }
  worker.onmessage = ({data}) => {
    if (closed) return;
    if (data.failure) return fail(data.failure);
    if (data.ready) {
      windowStart = since = performance.now();
      modelMs = Math.round(since-before);
      return next();
    }
    const {points, latency, handedness} = data;
    count++;
    coverage[points.length]++;
    lastConfidence = handedness;
    const w = video.videoWidth, h = video.videoHeight;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.clearRect(0,0,w,h);
    // The preview mirrors x, so low source x appears on the right.
    let direction;
    let multiple = false;
    let incomplete = false;
    for (const hand of points) {
      if (hand.length !== 21) incomplete = true;
      for (const {x,y} of hand) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
          incomplete = true;
          continue;
        }
        const horizontal = x < .06 ? 'left' : x > .94 ? 'right' : null;
        const vertical = y < .06 ? 'down' : y > .94 ? 'up' : null;
        const cue = horizontal || vertical;
        if ((horizontal && vertical) || (cue && direction && direction !== cue)) multiple = true;
        if (cue) direction = cue;
        ctx.beginPath();
        ctx.arc(x*w,y*h,Math.max(3,w/100),0,Math.PI*2);
        ctx.fillStyle = '#ffdf56';
        ctx.fill();
        ctx.stroke();
      }
    }
    const edge = Boolean(direction);
    let hint = !points.length ? (limit === 2 ? 'Show both hands in the frame.' : 'Show one hand in the frame.') :
      multiple ? 'Move your hands toward the center.' :
      edge ? 'Move ' + direction + ' toward the center.' :
      limit === 2 && points.length === 1 ? 'Bring your other hand into view.' :
      limit === 2 ? 'Both hands in view.' : 'Hand in view.';
    const now = performance.now();
    if (guided) {
      // Require consecutive video samples. A stalled worker cannot complete a hold.
      const clear = points.length === limit && !edge && !incomplete;
      if (!clear || previous === null || last - previous > 500 || now - sampledAt > 500) {
        centeredSince = null;
      }
      if (clear && now - sampledAt <= 500) {
        centeredSince ??= last;
        hint = last - centeredSince >= 1000 ? 'One second left.' : 'Stay in frame for two seconds.';
      } else if (clear) hint = 'Tracking is slow. Try one hand or another mode.';
      else if (incomplete) hint = 'Show all your fingers clearly.';
      previous = last;
      el('hold').value = centeredSince === null ? 0 : last - centeredSince;
    }
    if (message.textContent !== hint) message.textContent = hint;
    completedAt = now;
    totalInference += latency;
    totalDelay += now - sampledAt;
    samples++;
    inference += latency;
    delay += now - sampledAt;
    // Refresh numbers at most twice a second, independently of the overlay.
    if (now - windowStart >= 500) {
      report(false);
      samples = inference = delay = 0;
      windowStart = now;
    }
    if (guided && centeredSince !== null && last - centeredSince >= 2000) {
      finish('Framing complete. Camera off. You stayed in view for two seconds.');
      return;
    }
    busy = false;
    submit();
  };
}

function finish(text = 'Camera off. Start again when ready.') {
  generation++;
  el('consent').hidden = false;
  el('hold').hidden = true;
  dispose();
  dispose = () => {};
  release(video.srcObject);
  video.srcObject = null;
  video.hidden = true;
  stop.hidden = true;
  start.hidden = false;
  start.disabled = opening;
  start.textContent = 'Retry camera';
  message.textContent = text;
  if (text && !opening && !document.hidden) start.focus();
}

el('practice').onclick = () => {
  window.dispatchEvent(new Event('practice'));
  el('watch').hidden = true;
  el('panel').hidden = false;
  el('readings').hidden = true;
  start.textContent = 'Start Camera';
  el('back').focus();
};
el('back').onclick = () => {
  finish('');
  el('panel').hidden = true;
  el('watch').hidden = false;
  el('practice').focus();
};
start.onclick = async () => {
  if (opening || start.hidden || document.hidden || el('panel').hidden) return;
  const session = ++generation;
  opening = true;
  el('consent').hidden = true;
  el('hold').value = 0;
  el('hold').hidden = !el('guided').checked;
  el('readings').hidden = true;
  for (const id of ['fps','inference','delay']) el(id).textContent = '--';
  start.hidden = true;
  stop.hidden = false;
  stop.focus();
  message.textContent = 'Opening camera...';
  try {
    const before = performance.now();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { exact: 'user' }, width: { ideal: 640 }, height: { ideal: 480 } }
    });
    if (session !== generation) return release(stream);
    video.srcObject = stream;
    video.hidden = false;
    stream.getVideoTracks()[0].onended = () => {
      if (session === generation) finish('Camera disconnected.');
    };
    await video.play();
    if (session !== generation) return;
    const cameraMs = Math.round(performance.now()-before);
    message.textContent = 'Mirrored preview. Loading hand tracking...';
    el('readings').hidden = false;
    el('stats').textContent = 'Start to playback ' + cameraMs + ' ms';
    try { track(session, cameraMs); }
    catch {
      if (el('guided').checked) finish('Tracking unavailable. Camera off. Retry or use free preview.');
      else message.textContent = 'Hand tracking unavailable. Preview only.';
    }
  } catch (error) {
    if (session === generation) finish(error.name === 'NotAllowedError'
      ? 'Camera denied. Retry or allow Camera in Android app settings. You can still watch Habi.'
      : 'Front camera unavailable. Retry or go back to Habi.');
  } finally {
    opening = false;
    start.disabled = false;
    if (session !== generation && !document.hidden && !el('panel').hidden) start.focus();
  }
};
window.stopPractice = () => { if (!stop.hidden) finish(); };
stop.onclick = window.stopPractice;
window.addEventListener('pagehide', window.stopPractice);
document.addEventListener('visibilitychange', () => { if (document.hidden && video.srcObject) window.stopPractice(); });
