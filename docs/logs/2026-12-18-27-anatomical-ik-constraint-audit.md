# Anatomical IK constraint audit

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-26-eliminate-short-hand-dropout-flicker-with-temporal-continuity-an](2026-12-18-26-eliminate-short-hand-dropout-flicker-with-temporal-continuity-an.md)

## Goal and changes

Owner wants plausible motion under tracking errors. Audited [retargetThree.ts](../../apps/web/lib/motion/retargetThree.ts) and queued work on the [workboard](../../WORKBOARD.md). No runtime edits.

## What worked

Habi already uses two-bone arm IK, reach limits, a visibility-aware elbow pole and recent hand history. Preserve logs 24 and 26 controls.

## What failed

The 1.85 radian cap admits a 90 degree sideways index PIP bend. Opposite curls give identical unsigned angle metrics. A wrist angle cap also cannot distinguish flexion from lateral deviation. These synthetic findings do not explain every live flicker.

## Verification and next step

Run from the root in PowerShell. The three PIP results were 90, 46.6 and 46.6 degrees. Add signed flexion and lateral error to the tests.

```powershell
Set-Location apps/web/scripts
$src = Get-Content diagnose-forward-point.mjs -Raw
$src.Split([string[]]@('for (const [label, cfg]'),[System.StringSplitOptions]::None)[0] + @'
for (const mode of ['sideways','curl','reverse']) {
 const root=loadHabiSkeleton(), rig=new SchoolboyRetargeter(root), norm=new LiveNormalizer(), filter=new OneEuroMotionFilter();
 for(let i=0;i<15;i++){
  const raw=synthHandScenario({indexCurlRad:mode==='curl'?1.25:mode==='reverse'?-1.25:0});raw.t=i/30;
  if(mode==='sideways'){
   const w=raw.leftHandWorld;
   for(const [j,len] of [[7,.024],[8,.042]]){
    const [x,y,z]=w[6];w[j]=[x-len,y,z];
    raw.leftHand[j]=[.5+1.15*(.22+x-len)/.72,.5+1.15*(-.05+y)/(.72*720/1280),-.18]
   }
  }
  rig.applyFrame(filter.filter(norm.normalize(raw,false)),false);
 }
 console.log(mode,measureRenderedRig(root,'Left').indexAngles)
}
'@ | rtk proxy node --input-type=module
```

### Implementation brief for Neon

1. Keep analytical arm IK. Reject nonfinite, degenerate and unreliable inputs before caching. Cache the last valid constrained pose separately from observations.
2. Derive joint axes from the bind pose and calibrate both sides with open and curled hands. Use signed hinges for middle and distal finger joints, independent knuckle spread and separate thumb opposition. Reject sideways bends while preserving deliberate curl and natural extension.
3. Separate forearm twist from wrist flexion and deviation. Bound shoulder swing and twist in torso space. Constrain elbow flexion and bend direction near full reach. Project unreachable targets into feasible space. Verify final transforms after smoothing.
4. Reuse dropout history. Carry valid local poses briefly with reliable parent motion. Fade to rest on prolonged loss and blend back on recovery. Flag uncertain intervals. Reset on stream and mirror changes.
5. Test both sides, mirroring, impossible inputs, one-frame spikes, missing joints, sustained loss, fast fingerspelling, face contact and cross-body signs. Compare peak errors, wrist jumps and p95 cost. Run the pointing and dropout diagnostics and live and upload checks. Keep recognition paused.

## Follow-ups
- [2026-12-18-28-implement-anatomically-constrained-ik-with-signed-finger-hinges · Implement anatomically constrained IK with signed finger hinges, decomposed wrist, and review flagging](2026-12-18-28-implement-anatomically-constrained-ik-with-signed-finger-hinges.md)
