# UGN.AI Presenter Player Design Review (Habi & Aya)

[Presenter concepts](README.md) · [Design rules](../../DESIGN.md) · [Avatar flow](../avatars.md) · [Rig brief](../avatar-rig.md) · [Interactive mockup](player-mockups.html)

> **Design review only.** All stills below are AI-generated concept references carrying **no intended FSL meaning**. The live dictionary player and data model in `apps/web` remain unchanged.

## 1. Tested Layouts & Smallest Frame

- **Desktop layout**: Tested at `1440px` CSS width (`scrollWidth === clientWidth`, zero horizontal overflow). Places the unobstructed signing frame and playback controls on the left, with **Choose demonstration**, **Presenter**, and attributed metadata (**Context**, **Region**, **Contributor**, **Linguistic review**) alongside on the right.
- **Smallest phone layout**: Tested at **`320px` CSS width** (`scrollWidth === clientWidth`, zero horizontal overflow). Stacks the unobstructed signing frame above the seek bar, 3-column transport row (**Pause**, **Replay**, **Loop**), full-width **Speed** row (`0.5×`, `0.75×`, `1×`, `1.25×`), **Choose demonstration**, **Presenter**, and single-column metadata.
- **Keyboard & focus**: Every control (seek slider, Pause, Replay, Loop, Speed, Choose demonstration, Presenter) is keyboard-operable with `>= 44px` touch targets and a high-contrast `3px` `#B45309` focus ring distinct from green selection.
- **Presenter switching**: Switching **Presenter** between **Habi** and **Aya** preserves the active demonstration (`Sample A`), contributor credit (`UGN.AI Studio`), linguistic review badge (`Expert Validated`), and playback timestamp (`0:01.8 / 0:04.0`).

| Desktop — Two eligible presenters (Habi) | Desktop — Switched to Aya (same demo & time) |
| --- | --- |
| [![Desktop Habi](mockups/desktop-1440-two-presenters-habi.png)](mockups/desktop-1440-two-presenters-habi.png) | [![Desktop Aya](mockups/desktop-1440-two-presenters-aya.png)](mockups/desktop-1440-two-presenters-aya.png) |

| Phone 320px — Two eligible presenters | Phone 320px — No eligible animation |
| --- | --- |
| [![Phone 320px Habi](mockups/phone-320-two-presenters.png)](mockups/phone-320-two-presenters.png) | [![Phone 320px No Animation](mockups/phone-320-no-animation.png)](mockups/phone-320-no-animation.png) |

## 2. Eligibility States & Privacy Boundaries

- **Two eligible presenters**: Both **Habi** and **Aya** are selectable under **Presenter**, separate from **Choose demonstration**.
- **One eligible presenter** ([desktop mockup](mockups/desktop-1440-one-presenter.png)): **Habi** remains playable while **Aya** is marked `Unavailable (in review)` with a plain-language note explaining why only Habi is offered.
- **No eligible animation** ([desktop mockup](mockups/desktop-1440-no-animation.png), [320px phone mockup](mockups/phone-320-no-animation.png)): Retains the bilingual heading, category, definition, and demonstration metadata while explaining that animation is unavailable. **Never displays or falls back to the private source recording.**
- **Private contributor comparison** ([private concept mockup](mockups/desktop-1440-private-comparison.png)): Kept strictly separate from public dictionary screens, with explicit **Private original recording** vs. **Public animation preview** labeling and **Accept preview**, **Retry conversion**, **Record again**, and **Discard** actions. Personal avatar creation remains deferred.

## 3. Warm Ivory vs. Slate Backdrop & Visibility Findings

[![Warm ivory vs Slate comparison](mockups/desktop-1440-backdrop-comparison.png)](mockups/desktop-1440-backdrop-comparison.png)

### Hand, Face & Framing Issues to Verify in Blender Renders

1. **Headroom above crown is tight in the concept stills**: The upper-right portraits in `habi.png` and `aya.png` leave only ~5% margin above the top of the head. Real FSL signs frequently rise to or above the forehead/crown. **Recommendation**: Pull the Blender camera back to reserve **~18–22% headroom above the crown** and **~15–20% lateral reach beyond each shoulder**, rendered without mirroring and displayed with `object-fit: contain`.
2. **Slate (`#36383C`) tradeoffs**:
   - *Strength*: Warm Filipino skin tones, palms, and fingertips have high luminance contrast against slate when hands move outside the torso.
   - *Risk*: Habi's dark forest-green shirt, Aya's deep-teal shirt, and both presenters' black hair have low outer-contour separation against dark slate. Head tilts and shoulder shifts may soften on dim phone screens.
3. **Warm Ivory (`#FAF0E0`) tradeoffs**:
   - *Strength*: Hairline, eyebrows, head silhouette, tied-back hair, and both shirts read cleanly against warm ivory and harmonize with the UGN.AI `#F7F8F3` canvas.
   - *Risk*: Light-lit palms and fingertips extending outside the torso have lower edge contrast against ivory than against slate.
4. **Next test with Deaf FSL reviewers & Blender renders**: Once Codex produces upper-body Blender renders for Habi and Aya, test real signing motion (including high overhead signs, hand-to-face contact, and dark-shirt overlap) on **Warm Ivory**, **Slate**, and a **mid-tone cool slate/sage compromise** at both `320px` mobile and desktop widths.
