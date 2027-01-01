const el = id => document.getElementById(id);
const video = el('preview'), start = el('start'), stop = el('stop');
const message = el('message');
const release = stream => stream?.getTracks().forEach(track => track.stop());
let generation = 0;
let opening = false;
let dispose = () => {};

function track(session, cameraMs) {
  const canvas = el('overlay'), ctx = canvas.getContext('2d');
  const worker = new Worker('./hands.js');
  const before = performance.now();
  let callback, last = -Infinity, since, count = 0, modelMs, detected = 0;
  let closed = false;
  dispose = () => {
    closed = true;
    worker.terminate();
    if (callback != null) video.cancelVideoFrameCallback(callback);
    canvas.width = 0;
  };
  function fail(reason) {
    if (closed) return;
    dispose();
    message.textContent = 'Hand tracking unavailable. Preview only.';
    el('stats').textContent = reason;
  }
  worker.onerror = e => fail(e.message);
  const next = () => { callback = video.requestVideoFrameCallback(frame); };
  async function frame(now, metadata) {
    if (closed) return;
    const time = metadata.mediaTime * 1000;
    if (time - last < 80) return next();
    last = time;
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
      since = performance.now();
      modelMs = Math.round(since-before);
      return next();
    }
    const {points, latency, handedness} = data;
    count++;
    if (points.length) detected++;
    const w = video.videoWidth, h = video.videoHeight;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.clearRect(0,0,w,h);
    let edge = false;
    for (const hand of points) {
      for (const {x,y} of hand) {
        if (Math.min(x,1-x,y,1-y) < .06) edge = true;
        ctx.beginPath();
        ctx.arc(x*w,y*h,Math.max(3,w/100),0,Math.PI*2);
        ctx.fillStyle = '#ffdf56';
        ctx.fill();
        ctx.stroke();
      }
    }
    const hint = !points.length ? 'Show a hand in the frame.' :
      edge ? 'Move your hands toward the center.' : 'Hands in view.';
    if (message.textContent !== hint) message.textContent = hint;
    const fps = count*1000/(performance.now()-since);
    el('stats').textContent = 'Camera ' + cameraMs + ' ms / model ' + modelMs +
      ' ms / ' + w + 'x' + h + ' / ' + fps.toFixed(1) + ' FPS / ' +
      Math.round(latency) + ' ms inference / hands in ' + detected + '/' + count +
      ' frames / handedness confidence ' + (handedness.map(v => v.toFixed(2)).join(', ') || 'n/a');
    next();
  };
}

function finish(text = 'Camera off. Start again when ready.') {
  generation++;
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
}

el('practice').onclick = () => {
  window.dispatchEvent(new Event('practice'));
  el('watch').hidden = true;
  el('panel').hidden = false;
  start.focus();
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
  start.hidden = true;
  stop.hidden = false;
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
    el('stats').textContent = 'Start to playback ' + cameraMs + ' ms';
    try { track(session, cameraMs); }
    catch { message.textContent = 'Hand tracking unavailable. Preview only.'; }
  } catch (error) {
    if (session === generation) finish(error.name === 'NotAllowedError'
      ? 'Camera denied. Retry or allow Camera in Android app settings. You can still watch Habi.'
      : 'Front camera unavailable. Retry or go back to Habi.');
  } finally {
    opening = false;
    start.disabled = false;
  }
};
window.stopPractice = () => { if (!stop.hidden) finish(); };
stop.onclick = window.stopPractice;
window.addEventListener('pagehide', window.stopPractice);
document.addEventListener('visibilitychange', () => { if (document.hidden && video.srcObject) window.stopPractice(); });
