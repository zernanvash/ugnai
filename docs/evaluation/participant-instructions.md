# Participant Instructions (Draft for Owner & Deaf FSL Educator Review)

> **Status: DRAFT — Not for distribution.** No participant recruitment, recording collection, or outreach is authorized in this sprint. Fields marked `[PENDING OWNER DECISION]` must be finalized by the project owner and reviewed by Deaf FSL community advisors before any session takes place.

[Evaluation protocol](../v3-independent-evaluation.md) · [Facilitator checklist](facilitator-checklist.md) · [Trial sheet](trial-sheet.md)

---

## Plain English

### What this session is about
We are testing a software matcher for five Filipino Sign Language (FSL) signs: **Hello / Kumusta**, **Thanks / Salamat**, **One / Isa**, **Two / Dalawa**, and **Three / Tatlo**, plus a few unrelated hand movements and rest pauses. We want to see how the matcher behaves with new signers before deciding whether it is ready for future practice tools.

**Important:** This software does **not** grade or judge your signing. If the matcher misses a sign or says "No prediction," that is a software limitation—never a statement that your FSL is wrong. Regional and personal signing styles are valid.

### What you will do
1. Sit or stand comfortably in front of a camera so your upper body, head, and hands are visible.
2. A facilitator will prompt each sign or short movement from the trial sheet, one at a time.
3. Between trials, relax your hands briefly so each attempt is clearly separated.
4. The session takes approximately `[PENDING OWNER DECISION: estimated duration, e.g. 15–20 minutes]`, including breaks.

### Your participation is voluntary
- You may **skip any sign**, **take a break**, or **stop the session at any time** for any reason, without penalty.
- You do not need to explain why you want to stop.

### What happens to your data
- **In-memory processing:** During live preview or framing checks, camera frames stay in the device's temporary memory (RAM) and are discarded immediately unless you explicitly choose to allow saving.
- **Proposed retained data (only with your separate permission):**
  - *Motion landmarks (`pre-ik-normalized-v1` JSON):* Numeric hand and upper-body joint positions extracted locally. Even without video, timing and movement patterns can still be identifying—we do **not** promise full anonymity.
  - *Original video (if separately requested):* `[PENDING OWNER DECISION: whether raw video is retained solely for Deaf FSL educator variant verification or discarded immediately after landmark extraction]`.
- **Who can access retained data:** `[PENDING OWNER DECISION: named project owner and specifically authorized Deaf FSL educator reviewers only]`. No public upload or third-party sharing occurs without separate permission.
- **Retention period:** `[PENDING OWNER DECISION: specific retention duration, e.g. X months after evaluation completion, after which files are deleted]`.
- **No personal details in technical files:** Your name and contact details are kept strictly off-repository in a separate consent record, never inside motion files or evaluation manifests.

### Separate permission choices
You will be asked to choose **Yes or No separately** for each purpose. Saying Yes to one does **not** grant permission for any other:
1. **Recording:** Allowing the session to be captured locally for this evaluation.
2. **Storage:** Keeping derived motion landmarks (and, if applicable, private review video) for the stated retention period.
3. **Publication:** Allowing any future public display (e.g., an animated avatar demonstration). *Default for this evaluation: **No**.*
4. **Machine learning / recognition evaluation:** Allowing your normalized motion landmarks to be scored offline by the frozen V3 matcher (and separately whether they may ever be used for future model training).

### Withdrawal and deletion
- You may withdraw permission for any or all purposes at any time—during the session or afterward—by contacting `[PENDING OWNER DECISION: owner / privacy contact name and channel]`.
- On withdrawal, we will mark your opaque sample IDs as `withdrawn`, exclude them from all evaluation manifests and future runs, and delete retained local files within `[PENDING OWNER DECISION: deletion SLA, e.g. 7 calendar days]`.
- Aggregate statistics already published in summary reports cannot identify you individually, and any limits on recalling previously shared aggregate summaries will be explained clearly before you consent.

---

## Payak na Filipino (Tagalog)

### Tungkol saan ang sesyong ito
Sinusubukan namin ang isang software na kumikilala ng limang senyas sa Filipino Sign Language (FSL): **Hello / Kumusta**, **Thanks / Salamat**, **One / Isa**, **Two / Dalawa**, at **Three / Tatlo**, kasama ang ilang hindi kaugnay na galaw ng kamay at pahinga. Nais naming malaman kung paano gumagana ang software sa mga bagong signer bago magdesisyon kung handa ito para sa mga susunod na kasangkapan sa pagsasanay.

**Mahalaga:** **Hindi** nito minamarkahan o hinuhusgahan ang iyong pag-senyas. Kung hindi makilala ng software ang senyas o lumabas ang "Walang hula / No prediction," limitasyon ito ng software—hindi kailanman nangangahulugang mali ang iyong FSL. Tanggap at wasto ang iba't ibang istilo at rehiyonal na baryante ng pag-senyas.

### Ano ang iyong gagawin
1. Umupo o tumayo nang komportable sa harap ng kamera upang makita nang malinaw ang iyong itaas na katawan, ulo, at mga kamay.
2. Sasabihin o ipapakita ng facilitator ang bawat senyas o maikling galaw mula sa trial sheet, isa-isa.
3. Sa pagitan ng bawat subok, ipahinga sandali ang iyong mga kamay upang malinaw ang simula at wakas ng bawat galaw.
4. Tatagal ang sesyon nang humigit-kumulang `[PENDING OWNER DECISION: tinatayang tagal, hal. 15–20 minuto]`, kasama ang mga pahinga.

### Boluntaryo ang iyong paglahok
- Maaari kang **lumaktaw ng kahit anong senyas**, **magpahinga**, o **huminto anumang oras** nang walang kapalit o parusa.
- Hindi mo kailangang magpaliwanag kung nais mong huminto.

### Ano ang mangyayari sa iyong datos
- **Pansamantalang memorya (RAM):** Habang nag-aayos ng framing o live preview, nananatili lamang ang mga frame ng kamera sa pansamantalang memorya ng device at agad na binubura maliban kung malinaw kang pumayag na i-save ito.
- **Imumungkahing itatagong datos (kung may hiwalay kang pahintulot lamang):**
  - *Motion landmarks (`pre-ik-normalized-v1` JSON):* Mga numerong posisyon ng kamay at itaas na katawan na kinukuha nang lokal. Kahit walang video, maaari pa ring makilala ang isang tao sa kanyang tiyempo at galaw—kaya **hindi** kami nangangako ng ganap na pagiging hindi nakikilala (anonymity).
  - *Orihinal na video (kung hiwalay na hihilingin):* `[PENDING OWNER DECISION: kung itatago ba nang pribado ang raw video para lamang sa pagsusuri ng Deaf FSL educator o agad na buburahin matapos kunin ang landmarks]`.
- **Sino ang makakakita ng itinagong datos:** `[PENDING OWNER DECISION: nakatalagang may-ari ng proyekto at mga awtorisadong Deaf FSL educator reviewer lamang]`. Walang pampublikong pag-upload o pagbabahagi sa ibang partido nang walang hiwalay na pahintulot.
- **Tagal ng pagtatago (Retention period):** `[PENDING OWNER DECISION: eksaktong tagal bago tuluyang burahin ang mga file]`.
- **Walang personal na impormasyon sa mga teknikal na file:** Ang iyong pangalan at contact details ay itinatago lamang sa hiwalay na rekord ng pahintulot sa labas ng repository, at hindi kailanman inilalagay sa mga motion file o manifest.

### Hiwalay na mga pahintulot
Tatanungin ka ng **Oo o Hindi nang hiwalay** para sa bawat layunin. Ang pagsagot ng Oo sa isa ay **hindi** nangangahulugang pumapayag ka sa iba:
1. **Pag-record (Recording):** Pahintulot na i-record nang lokal ang sesyon para sa pagsusuring ito.
2. **Pagtatago (Storage):** Pahintulot na itago ang motion landmarks (at, kung naaangkop, pribadong review video) sa itinakdang panahon.
3. **Paglalathala (Publication):** Pahintulot para sa anumang pampublikong pagpapakita sa hinaharap (hal. animated avatar). *Default para sa pagsusuring ito: **Hindi**.*
4. **Machine learning / pagsusuri ng recognition:** Pahintulot na suriin nang offline ang iyong normalized landmarks gamit ang frozen V3 matcher (at hiwalay na pahintulot kung magagamit ba ito sa hinaharap para sa pag-train ng modelo).

### Pagbawi ng pahintulot at pagbura ng datos
- Maaari mong bawiin ang iyong pahintulot para sa isa o lahat ng layunin anumang oras—habang nagaganap ang sesyon o pagkatapos nito—sa pamamagitan ng pakikipag-ugnayan kay `[PENDING OWNER DECISION: pangalan at paraan ng pakikipag-ugnayan sa may-ari / privacy contact]`.
- Kapag binawi ang pahintulot, mamarkahan ang iyong opaque sample IDs bilang `withdrawn`, aalisin sa lahat ng manifest at susunod na pagsusuri, at buburahin ang mga itinagong lokal na file sa loob ng `[PENDING OWNER DECISION: bilang ng araw ng pagbura, hal. 7 araw]`.
- Ipinaliwanag nang malinaw bago ka pumayag ang anumang limitasyon sa pagbawi ng mga naibahaging buod na istatistika (aggregate statistics) na hindi na nakaturo sa isang indibidwal.
