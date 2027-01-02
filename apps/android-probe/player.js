const byId = id => document.getElementById(id);
const report = text => byId('statusText').textContent = text;
const controls = document.querySelectorAll('#watch .controls button, #watch input, #speed');
let player, generation = 0;

window.addEventListener('leaveLab', () => { generation++; });
window.addEventListener('loadPlayer', async ({word}) => {
  const session = ++generation;
  const demo = word?.demo;
  byId('stage').hidden = true;
  byId('clock').textContent = '';
  byId('playerTitle').textContent = demo ? word.english : 'Habi lab';
  byId('motionNote').textContent = demo ? demo.variant + ' / ' + demo.credit :
    'Synthetic movement only. This is not an FSL sign.';
  controls.forEach(control => control.disabled = true);
  report('Loading Habi...');
  try {
    player ??= createPlayer();
    const open = await player;
    let clip = null;
    if (generation !== session) return;
    if (demo) {
      const response = await fetch('./' + demo.file);
      if (!response.ok) throw Error('Missing demonstration');
      clip = await response.json();
      if (!clip) throw Error('Empty demonstration');
    }
    if (generation !== session) return;
    open(clip);
    byId('stage').hidden = false;
    controls.forEach(control => control.disabled = false);
  } catch (error) {
    if (generation === session) report(demo ? 'Demonstration unavailable.' : 'Renderer failed: ' + error.message);
  }
});

async function createPlayer() {
  const {createHandGuide, front} = await import('./habiInspection.js');
  const {applyPlaybackPose, REST_TRANSITION_SEC} = await import('./deterministicPoseClip.js');
  const T = await import('three');
  const {GLTFLoader} = await import('./examples/jsm/loaders/GLTFLoader.js');
  const renderer = new T.WebGLRenderer({alpha:true, antialias:true});
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(36, 1, 0.01, 100);
  const loadStart = performance.now();
  const {scene:model} = await new GLTFLoader().loadAsync('./Habi.glb');
  const loadMs = Math.round(performance.now()-loadStart);
  const {setupRig} = await import('./rig.js');
  const {extent, fitted, synthetic} = setupRig(T, model, camera);
  scene.add(model, new T.HemisphereLight(0xffffff, 0xe7e7ff, 2.4));
  renderer.setSize(480,480,false);
  byId('stage').append(renderer.domElement);
  const seek = byId('seek'), play = byId('play');
  const guide = createHandGuide(model);
  scene.add(guide.dots);
  const bones = new Map();
  const meshes = [];
  model.traverse(node => {
    if (node.isBone) bones.set(node, node.quaternion.clone());
    if (node.morphTargetInfluences) meshes.push(node);
  });
  const lookup = {boneLookup:new Map([...bones.keys()].map(b => [b.name,b])), morphMeshes:meshes};
  let view, clip, duration;
  let position = 0, last = 0, request = null;
  function draw() {
    if (clip) applyPlaybackPose(clip, model, position/1000, lookup);
    else synthetic(position, duration);
    guide.update(camera, view, extent, fitted);
    renderer.render(scene, camera);
    const time = (position/1000).toFixed(2) + ' / ' + (duration/1000).toFixed(2) + ' s';
    seek.setAttribute('aria-valuetext', time);
    byId('clock').textContent = time;
    seek.value = position;
  }
  function pause() {
    if (request !== null) cancelAnimationFrame(request);
    request = null;
    play.textContent = position === duration ? 'Replay' : 'Play';
  }
  let frames = 0, since = 0;
  function tick(now) {
    frames++;
    if (now - since >= 1000) {
      report('Habi load ' + loadMs + ' ms / ' + (frames*1000/(now-since)).toFixed(1) + ' FPS');
      frames = 0;
      since = now;
    }
    position += Math.max(0, now-last) * Number(byId('speed').value);
    last = now;
    if (byId('loop').checked) position %= duration;
    position = Math.min(position, duration);
    draw();
    if (position === duration) pause();
    else request = requestAnimationFrame(tick);
  }
  play.onclick = () => {
    if (request !== null) return pause();
    if (position === duration) position = 0;
    since = last = performance.now();
    frames = 0;
    play.textContent = 'Pause';
    request = requestAnimationFrame(tick);
  };
  function jump(ms) {
    position = Math.max(0, Math.min(duration, ms));
    pause();
    draw();
  }
  seek.oninput = () => jump(Number(seek.value));
  byId('restart').onclick = () => jump(0);
  byId('stepBack').onclick = () => jump(position - 100);
  byId('stepNext').onclick = () => jump(position + 100);
  byId('turn').onclick = () => { view.angle = (view.angle + 45) % 360; draw(); };
  byId('joints').onchange = e => { view.joints = e.target.checked; draw(); };
  const views = document.querySelectorAll('[data-focus]');
  function focus(side) {
    view.focus = side;
    byId('stage').setAttribute('aria-label', side === 'Both' ? 'Habi, full view' : 'Habi, ' + side.toLowerCase() + ' hand');
    if (side === 'Both') view.angle = 0;
    for (const button of views) button.setAttribute('aria-pressed', String(button.dataset.focus === side));
    draw();
  }
  for (const button of views) button.onclick = () => focus(button.dataset.focus);
  document.addEventListener('visibilitychange', () => document.hidden ? pause() : (!byId('stage').hidden && draw()));
  window.addEventListener('pagehide', pause);
  window.addEventListener('blur', pause);
  window.addEventListener('practice', pause);
  window.addEventListener('leaveLab', pause);
  return data => {
    pause();
    for (const [bone, quaternion] of bones) bone.quaternion.copy(quaternion);
    for (const mesh of meshes) mesh.morphTargetInfluences.fill(0);
    if (data && data.boneNames.some(name => !model.getObjectByName(name)?.isBone)) throw Error('Rig mismatch');
    clip = data && {...data, frameCount:data.frameStarts.length,
      hasFaceData:Boolean(data.faceWeights), playbackDurationSec:data.durationSec + 2*REST_TRANSITION_SEC};
    duration = clip ? Math.ceil(clip.playbackDurationSec * 1000) : 2400;
    seek.max = duration;
    position = 0;
    view = {...front, joints:byId('joints').checked};
    pause();
    focus('Both');
    report('Habi load ' + loadMs + ' ms');
  };
}
