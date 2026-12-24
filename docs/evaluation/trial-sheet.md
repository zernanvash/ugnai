# Independent Evaluation Trial Sheet (Draft for Review)

> **Purpose:** Record each trial's prompted condition, tracking usability, and Deaf FSL educator variant review **separately** from the expected matcher label. Do **not** lock `expectedConcept` in `ugnai-eval-manifest-v1` until educator review is complete. Never write participant names or contact details on this sheet—use opaque IDs only.

[Evaluation protocol](../v3-independent-evaluation.md) · [Participant instructions](participant-instructions.md) · [Facilitator checklist](facilitator-checklist.md)

## Session Header (Opaque IDs Only)
- **Session ID:** `eval_session_YYYYMMDD_XX`
- **Opaque Signer Group ID:** `eval_group_XX` (must be disjoint from `referenceSignerGroups` and `developmentSignerGroups`)
- **Off-Repo Cohort/Consent Log Ref:** `off-repo-ref-XXXX`
- **Facilitator Initials (off-repo key):** `____`
- **Deaf FSL Educator Reviewer ID (off-repo key):** `____`
- **Camera / Lighting Notes (no PII):** `________________________________`

## Deaf FSL Educator Pre-Lock Variant Review Prompts
Before freezing `expectedConcept` labels for this session, qualified Deaf FSL educators should review and note:
1. **Signing height:** Especially for `One`, `Two`, `Three`, and `Hello` (chest-level vs. shoulder-level vs. face-level variations).
2. **Thumb position & opposition:** Especially for `Three` (thumb + index + middle vs. index + middle + ring) and `One`/`Two` (tucked vs. relaxed thumb).
3. **One-handed vs. two-handed execution:** Especially for `Thanks / Salamat` and regional variants.
4. **Regional or dialectal differences:** Record valid regional variants as `variant_flagged_for_review` with educator notes rather than marking them "incorrect."

---

## Trial Log Table

| Trial # | Sample ID | Prompted Condition | Category | Expected Label (Lock after review) | Usability (`usable` / `incomplete_tracking` / `aborted`) | Variant Review (`expert_reviewed` / `variant_flagged_for_review` / `control_verified`) | Uncertainty (`yes` / `no`) | Educator / Variant Notes (height, thumb, handedness, regional variant) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | `eval_idle_01` | Neutral rest / hands down (3 s) | Idle control | `null` (`idle`) | | | | |
| 02 | `eval_hello_01` | **Hello / Kumusta** (Attempt 1) | Target | `hello` | | | | |
| 03 | `eval_thanks_01` | **Thanks / Salamat** (Attempt 1) | Target | `thanks` | | | | |
| 04 | `eval_ctrl_palm_01` | Static open palm or closed fist held in signing space | Control (`static_palm`) | `null` | | | | |
| 05 | `eval_one_01` | **One / Isa** (Attempt 1) | Target | `one` | | | | |
| 06 | `eval_two_01` | **Two / Dalawa** (Attempt 1) | Target | `two` | | | | |
| 07 | `eval_ctrl_num_01` | Unrelated number (e.g., **Four** or **Five**) | Control (`similar_number`) | `null` | | | | |
| 08 | `eval_three_01` | **Three / Tatlo** (Attempt 1) | Target | `three` | | | | |
| 09 | `eval_ctrl_twohand_01` | Unrelated two-handed sign or symmetrical motion | Control (`two_handed`) | `null` | | | | |
| 10 | `eval_hello_02` | **Hello / Kumusta** (Attempt 2) | Target | `hello` | | | | |
| 11 | `eval_thanks_02` | **Thanks / Salamat** (Attempt 2) | Target | `thanks` | | | | |
| 12 | `eval_one_02` | **One / Isa** (Attempt 2) | Target | `one` | | | | |
| 13 | `eval_two_02` | **Two / Dalawa** (Attempt 2) | Target | `two` | | | | |
| 14 | `eval_three_02` | **Three / Tatlo** (Attempt 2) | Target | `three` | | | | |
| 15 | `eval_ctrl_palm_02` | Unrelated resting / scratching / adjusting glasses | Control (`static_palm`) | `null` | | | | |
| 16 | `eval_incomplete_01` | Natural or partially occluded hand / brief frame exit | Incomplete tracking | `null` (`incomplete_tracking`) | | | | |

## Handling Unusable Attempts
- **Do not silently delete** unusable attempts from the session log. Record them as `incomplete_tracking` or `aborted` with the reason (e.g., hand left frame, occlusion, participant paused).
- In the manifest, keep valid incomplete-tracking stress cases only if explicitly labeled as control/diagnostic cases or report the **unusable-attempt rate** separately alongside target recall and false-accept rate so selection bias is transparent.
- Any trial where the participant withdrew consent must be excluded prior to manifest creation and logged only as a withdrawn count in the off-repo consent log.
