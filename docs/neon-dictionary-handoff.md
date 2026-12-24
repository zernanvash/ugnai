# Neon handoff | UGN.AI dictionary and guided practice

**Assigned to Antigravity Neon on 2026-12-20. Ready to start.** The owner wants a playful FSL repository for Filipino beginners of all ages. A visitor should find a sign, watch Habi, try it on camera and get one useful cue. Build a broad browsing experience with a small, carefully tested practice set.

Read [AGENTS.md](../AGENTS.md), [D09](decisions.md#d09), the [implementation plan](dictionary-practice.md), [design guide](../DESIGN.md), [avatar rules](avatars.md) and [recent changes](logs/README.md). The [workboard](../WORKBOARD.md) tracks progress. This assignment supersedes older course, Blender and avatar redesign tasks. Preserve the current checkout and existing work.

## First working demo

Start with **Plasa / Pagbati** and inspect **Hello / Kumusta** as a candidate. This is a suggested starting point, subject to review. Use another sign if evidence supports it. A dictionary word, a dataset label and a verified demonstration are separate records.

- [ ] **Inventory.** Match local labels to concepts and variants. Record which entries can be browsed, watched or practiced, the evidence for each status and missing approvals. Check [dataset intake](logs/2026-12-17-04-inspect-downloaded-fsl-datasets.md) and [source credits](../research/ATTRIBUTION.md). Avoid treating food examples as animal signs. Keep private assets outside the public bundle.
- [ ] **Explore.** Build an original illustrated Filipino neighborhood with labeled places, equivalent list and bilingual search. Use the existing [dictionary](../apps/web/app/dictionary.tsx). Preserve entry links, pagination, return state and review labels. Keep Learn available as Under development. No sign-in or camera to browse.
- [ ] **Watch.** Reuse the [browser lab](../apps/web/app/lab/motion-capture/MotionCaptureLab.tsx) and [Habi](../apps/web/public/lab/UGNAI-Habi.glb). Test a permitted example privately without Blender. Provide replay and slow playback. Keep the original private. Require rights, review and animation fidelity for the exact variant before enabling public playback.
- [ ] **Try.** Load tracking on request. Show live framing tips and a visual countdown, then capture one short attempt locally. Ask for video only. Provide stop, retry and a camera-free route. Release tracks on navigation and cancellation. Never upload or persist learner footage or landmarks.
- [ ] **Coach.** Compare observed motion before IK against the selected variant. Use one reviewer-approved feature. Distinguish a close match, one actionable cue and an uncertain capture. Avoid percentages or judgments about the entire sign. Test both hands, occlusion, low light, speed changes and legitimate variants. Keep assessment disabled until independently validated.

## If a reference or reviewer is unavailable

Continue with navigation, playback controls, framing, privacy and test fixtures. Label private experiments clearly. Keep public entries browse-only where necessary. Do not invent signs, fake successful feedback, or promote sample reviews. Record the exact missing evidence before expanding beyond one sign.

## Verification and handoff

Use Node 24 and native Windows from apps/web. Run `npm.cmd run dev:sqlite -- -p 3001` for local sample data. This overrides the database URL for that process. Supabase Auth can still use configured services. Keep testing local. No hosted writes, deployment, new model training or raw media publication.

Run `npm.cmd test`, `npm.cmd run check` and `npm.cmd run build`. Verify desktop, 320 px, keyboard, reduced motion and denied camera. Confirm the same entry opens from map, list and search. Check network requests and camera shutdown. Separate automated results from reviewer evidence.

Mark the [queue](../WORKBOARD.md#queue) active when starting. Follow the [log instructions](../AGENTS.md) for each distinct change. Link checks and remaining blockers, then continue through independent work. Return a demo URL, tested steps, preview or practice eligibility for each pilot entry, and outstanding decisions.
