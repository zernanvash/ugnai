// Dedicated worker. Only one transferred bitmap can be in flight.
async function initialize() {
  importScripts('./vision/vision_bundle.js');
  const files = await Vision.FilesetResolver.forVisionTasks('./vision/wasm');
  const hands = await Vision.HandLandmarker.createFromOptions(files, {
    baseOptions: {modelAssetPath:'./hand.task', delegate:self.name.startsWith('GPU') ? 'GPU' : 'CPU'},
    runningMode:'VIDEO', numHands:self.name.endsWith('1') ? 1 : 2,
    minHandDetectionConfidence:0.5, minHandPresenceConfidence:0.5, minTrackingConfidence:0.5
  });
  self.onmessage = ({data:{bitmap, time}}) => {
    try {
      const before = performance.now();
      const result = hands.detectForVideo(bitmap, time);
      postMessage({points:result.landmarks, latency:performance.now()-before,
        handedness:result.handedness.map(categories => categories[0]?.score)});
    } finally {
      bitmap.close();
    }
  };
  postMessage({ready:true});
}
initialize().catch(error => postMessage({failure:error.name}));
