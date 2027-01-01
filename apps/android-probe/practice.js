const el = id => document.getElementById(id);
const video = el('preview'), start = el('start'), stop = el('stop');
const message = el('message');
const release = stream => stream?.getTracks().forEach(track => track.stop());
let generation = 0;
let opening = false;

function finish(text = 'Camera off. Start again when ready.') {
  generation++;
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
    message.textContent = 'Mirrored preview. Keep your hands in view.';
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
