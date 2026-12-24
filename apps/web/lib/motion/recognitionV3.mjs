// Pure, browser- and Node-compatible UGN.AI Recognition Engine V3 core.
// ZERO Node-only imports (no node:fs, node:crypto, node:path). Safe for Module Web Workers.
// Offline evaluation & browser parity only; does not establish linguistic validity.

function deepFreeze(obj) {
  if (obj && typeof obj === "object" && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const value of Object.values(obj)) {
      deepFreeze(value);
    }
  }
  return obj;
}

export const RECOGNITION_V3_CONFIG = deepFreeze({
  version: "ugnai-recognition-v3.0.0",
  concepts: ["hello", "thanks", "one", "two", "three"],
  preprocessing: {
    minPoseConfidence: 0.45,
    minHandConfidence: 0.45,
    minPoseVisibility: 0.45,
    maxFrameDeltaSec: 0.12,
    minTrackFrames: 8,
    minShoulderWidth: 1e-6,
  },
  features: {
    handSelection: "active",
    thumbFeature: true,
    twoHandFlag: true,
    bodyNorm: true,
    thumbOpposition: true,
    temporalTrim: false,
  },
  weights: {
    bodyNormAbs: 0.45,
    bodyNormTraj: 0.65,
    rawX: 0.55,
    rawZ: 0.65,
    fingerBendDiv: 180,
    palmAxis: 0.22,
    tipOffset: 0.15,
    thumbIpDiv: 180,
    thumbReach: 0.55,
    thumbOppW: 0.45,
    thumbOppN: 0.15,
    thumbMcpDiv: 180,
    thumbMcpWeight: 0.5,
    twoHandFlag: 0.35,
  },
  matching: {
    k: 2,
    selectionMode: "nearest",
    dtwBandRatio: 0.25,
    maxDistance: 0.35,
    ratioLimit: 0.8,
    tieEpsilon: 1e-12,
    minCompetingClasses: 2,
  },
  exclusions: {
    bySourceId: true,
    byPath: true,
    byContentHash: true,
    bySignerId: true,
  },
});

export function canonicalizeConfig(config = RECOGNITION_V3_CONFIG) {
  const sortKeys = (val) => {
    if (Array.isArray(val)) return val.map(sortKeys);
    if (val && typeof val === "object") {
      const out = {};
      for (const k of Object.keys(val).sort()) {
        out[k] = sortKeys(val[k]);
      }
      return out;
    }
    return val;
  };
  return JSON.stringify(sortKeys(config));
}

function sub3(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function norm3(a) {
  return Math.hypot(a[0], a[1], a[2]);
}

function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function jointBend(a, b, c) {
  const x = sub3(b, a);
  const y = sub3(c, b);
  const lengths = norm3(x) * norm3(y);
  if (!Number.isFinite(lengths) || lengths < 1e-6) return NaN;
  const cos = dot3(x, y) / lengths;
  return (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI;
}

function trackPathLength(rows) {
  let len = 0;
  for (let i = 1; i < rows.length; i++) {
    len += Math.hypot(rows[i][0] - rows[i - 1][0], rows[i][1] - rows[i - 1][1]);
  }
  return len;
}

function medianValue(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

/**
 * Pure JS continuous hand track extraction matching apps/web/lib/motion/measureHand.ts.
 */
export function handTrack(frames, side, prep = RECOGNITION_V3_CONFIG.preprocessing) {
  if (!Array.isArray(frames)) return null;
  let rows = [];
  let run = [];
  let last = -Infinity;
  let lastIndex = -1;
  for (let index = 0; index < frames.length; index++) {
    const frame = frames[index];
    if (!frame || !frame.confidence) continue;
    const hand = side === "left" ? frame.leftHand : frame.rightHand;
    const a = frame.pose?.[11];
    const b = frame.pose?.[12];
    if (
      !a ||
      !b ||
      hand?.length !== 21 ||
      !(frame.confidence.pose >= prep.minPoseConfidence) ||
      !(frame.confidence[side] >= prep.minHandConfidence) ||
      (frame.poseVisibility &&
        !(
          frame.poseVisibility[11] >= prep.minPoseVisibility &&
          frame.poseVisibility[12] >= prep.minPoseVisibility
        ))
    ) {
      continue;
    }
    const width = Math.hypot(a[0] - b[0], a[2] - b[2]);
    if (!(width > prep.minShoulderWidth)) continue;
    const row = [
      (hand[0][0] - (a[0] + b[0]) / 2) / width,
      (hand[0][2] - (a[2] + b[2]) / 2) / width,
      ...[6, 10, 14, 18].map((i) => jointBend(hand[i - 1], hand[i], hand[i + 1])),
    ];
    if (!row.every(Number.isFinite) || !Number.isFinite(frame.t)) continue;
    if (index !== lastIndex + 1 || frame.t <= last || frame.t - last > prep.maxFrameDeltaSec) {
      run = [];
    }
    lastIndex = index;
    last = frame.t;
    run.push([...row, index]);
    if (run.length > rows.length) rows = run;
  }
  return rows.length >= prep.minTrackFrames ? rows : null;
}

export function selectHandTrack(frames, mode = "longest", prep = RECOGNITION_V3_CONFIG.preprocessing) {
  const left = handTrack(frames, "left", prep);
  const right = handTrack(frames, "right", prep);
  if (!left && !right) return null;
  if (left && !right) return { side: "left", rows: left, bothTracked: false };
  if (right && !left) return { side: "right", rows: right, bothTracked: false };

  if (mode === "active") {
    const lPath = trackPathLength(left);
    const rPath = trackPathLength(right);
    const lHeight = medianValue(left.map((r) => r[1]));
    const rHeight = medianValue(right.map((r) => r[1]));

    if (rPath > lPath * 1.35 && rPath - lPath > 0.25) {
      return { side: "right", rows: right, bothTracked: true };
    }
    if (lPath > rPath * 1.35 && lPath - rPath > 0.25) {
      return { side: "left", rows: left, bothTracked: true };
    }
    const lLongest = left.length >= right.length;
    const longPath = lLongest ? lPath : rPath;
    const longHeight = lLongest ? lHeight : rHeight;
    const shortHeight = lLongest ? rHeight : lHeight;
    if (longPath < 0.85 && shortHeight > longHeight + 0.3) {
      return {
        side: lLongest ? "right" : "left",
        rows: lLongest ? right : left,
        bothTracked: true,
      };
    }
    if (left.length === right.length && rPath > lPath + 0.05) {
      return { side: "right", rows: right, bothTracked: true };
    }
  }

  const useLeft = left.length >= right.length;
  return { side: useLeft ? "left" : "right", rows: useLeft ? left : right, bothTracked: true };
}

export function trimLeadingTrailingRest(rows) {
  if (!Array.isArray(rows) || rows.length < 16) return rows;

  const speeds = new Array(rows.length).fill(0);
  let maxSpeed = 0;
  for (let i = 1; i < rows.length; i++) {
    const s = Math.hypot(rows[i][0] - rows[i - 1][0], rows[i][1] - rows[i - 1][1]);
    speeds[i] = s;
    if (s > maxSpeed) maxSpeed = s;
  }

  const heights = rows.map((r) => r[1]);
  const maxHeight = Math.max(...heights);
  const minHeight = Math.min(...heights);
  const heightSpan = maxHeight - minHeight;

  if (maxSpeed < 0.04 && heightSpan < 0.12) return rows;

  const speedFloor = Math.max(0.015, maxSpeed * 0.18);
  const restHeightCut = minHeight + heightSpan * 0.2;

  const isRestLike = (i) => {
    const localSpeed = Math.max(speeds[i], i + 1 < rows.length ? speeds[i + 1] : 0);
    const lowHeight = heightSpan >= 0.12 ? rows[i][1] <= restHeightCut : true;
    return localSpeed < speedFloor && lowHeight;
  };

  let start = 0;
  while (start < rows.length && isRestLike(start)) start++;
  if (start < 3) start = 0;

  let end = rows.length - 1;
  while (end > start && isRestLike(end)) end--;
  if (rows.length - 1 - end < 3) end = rows.length - 1;

  if (start > 0) start = Math.max(0, start - 1);
  if (end < rows.length - 1) end = Math.min(rows.length - 1, end + 1);

  const trimmedLen = end - start + 1;
  if (trimmedLen < 8 || trimmedLen < Math.ceil(rows.length * 0.45)) {
    return rows;
  }
  return rows.slice(start, end + 1);
}

export function computeThumbOpposition(hand, sign) {
  const canonical = (pt) => [sign * pt[0], pt[1], pt[2]];
  const p0 = canonical(hand[0]);
  const p5 = canonical(hand[5]);
  const p9 = canonical(hand[9]);
  const p17 = canonical(hand[17]);
  const p1 = canonical(hand[1]);
  const p2 = canonical(hand[2]);
  const p3 = canonical(hand[3]);
  const p4 = canonical(hand[4]);

  const uRaw = sub3(p9, p0);
  const scale = norm3(uRaw);
  if (!Number.isFinite(scale) || scale < 1e-6) return null;
  const u = uRaw.map((v) => v / scale);

  const w0 = sub3(p17, p5);
  const nRaw = cross3(u, w0);
  const nLen = norm3(nRaw);
  if (!Number.isFinite(nLen) || nLen < 1e-6) return null;
  const n = nRaw.map((v) => v / nLen);
  const w = cross3(n, u);

  const rel4 = sub3(p4, p5);
  const oppW = dot3(rel4, w) / scale;
  const oppN = dot3(rel4, n) / scale;
  const thumbMcpDeg = jointBend(p1, p2, p3);

  if (!Number.isFinite(oppW) || !Number.isFinite(oppN) || !Number.isFinite(thumbMcpDeg)) {
    return null;
  }
  return { oppW, oppN, thumbMcpDeg };
}

export function sequence(frames, options = {}) {
  const {
    handSelection = "longest",
    thumbFeature = false,
    twoHandFlag = false,
    bodyNorm = false,
    thumbOpposition = false,
    temporalTrim = false,
    weights = RECOGNITION_V3_CONFIG.weights,
    preprocessing = RECOGNITION_V3_CONFIG.preprocessing,
  } = options;

  const selected = selectHandTrack(frames, handSelection, preprocessing);
  if (!selected) return null;
  const { side, bothTracked } = selected;
  const rows = temporalTrim ? trimLeadingTrailingRest(selected.rows) : selected.rows;
  if (!rows || rows.length < preprocessing.minTrackFrames) return null;

  const useLeft = side === "left";
  const sign = useLeft ? -1 : 1;

  const medX = bodyNorm ? medianValue(rows.map((r) => sign * r[0])) : 0;
  const medZ = bodyNorm ? medianValue(rows.map((r) => r[1])) : 0;

  const points = [];
  for (const [x, z, index, middle, ring, pinky, frame] of rows) {
    const hand = frames[frame][useLeft ? "leftHand" : "rightHand"];
    const cx = sign * x;
    const point = bodyNorm
      ? [
          Math.tanh(cx) * weights.bodyNormAbs,
          Math.tanh(z) * weights.bodyNormAbs,
          (cx - medX) * weights.bodyNormTraj,
          (z - medZ) * weights.bodyNormTraj,
          ...[index, middle, ring, pinky].map((v) => v / weights.fingerBendDiv),
        ]
      : [
          cx * weights.rawX,
          z * weights.rawZ,
          ...[index, middle, ring, pinky].map((v) => v / weights.fingerBendDiv),
        ];

    for (const [a, b] of [
      [0, 9],
      [5, 17],
    ]) {
      const axis = hand[b].map((v, i) => (v - hand[a][i]) * (i === 0 ? sign : 1));
      const length = Math.hypot(...axis);
      if (!Number.isFinite(length) || length < 1e-6) return null;
      point.push(...axis.map((v) => (weights.palmAxis * v) / length));
    }

    const scale = Math.hypot(...hand[9].map((v, i) => v - hand[0][i]));
    if (!Number.isFinite(scale) || scale < 1e-6) return null;
    for (const tip of [4, 8, 12, 16, 20]) {
      if (!hand[tip]?.every(Number.isFinite)) return null;
      point.push(
        ...hand[tip].map((v, i) => (weights.tipOffset * (v - hand[0][i]) * (i === 0 ? sign : 1)) / scale),
      );
    }

    if (thumbFeature) {
      const thumbIp = jointBend(hand[2], hand[3], hand[4]);
      if (!Number.isFinite(thumbIp)) return null;
      const thumbReach =
        Math.hypot(hand[4][0] - hand[0][0], hand[4][1] - hand[0][1], hand[4][2] - hand[0][2]) /
        scale;
      if (!Number.isFinite(thumbReach)) return null;
      point.push(thumbIp / weights.thumbIpDiv, thumbReach * weights.thumbReach);
    }

    if (thumbOpposition) {
      const opp = computeThumbOpposition(hand, sign);
      if (!opp) return null;
      point.push(
        opp.oppW * weights.thumbOppW,
        opp.oppN * weights.thumbOppN,
        (opp.thumbMcpDeg / weights.thumbMcpDiv) * weights.thumbMcpWeight,
      );
    }

    if (twoHandFlag) {
      point.push(bothTracked ? weights.twoHandFlag : 0);
    }
    points.push(point);
  }
  return points;
}

export function extractV3Sequence(frames, config = RECOGNITION_V3_CONFIG) {
  return sequence(frames, {
    ...config.features,
    weights: config.weights,
    preprocessing: config.preprocessing,
  });
}

export function distance(a, b, bandRatio = RECOGNITION_V3_CONFIG.matching.dtwBandRatio) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || b.length === 0) return Infinity;
  let prev = new Float64Array(b.length + 1).fill(Infinity);
  prev[0] = 0;
  for (let i = 1; i <= a.length; i++) {
    const row = new Float64Array(b.length + 1).fill(Infinity);
    for (let j = 1; j <= b.length; j++) {
      if (Math.abs(i / a.length - j / b.length) > bandRatio) continue;
      let sum = 0;
      for (let k = 0; k < a[i - 1].length; k++) sum += (a[i - 1][k] - b[j - 1][k]) ** 2;
      const cost = Math.sqrt(sum);
      row[j] = cost + Math.min(prev[j], row[j - 1], prev[j - 1] + cost);
    }
    prev = row;
  }
  return prev[b.length] / (a.length + b.length);
}

export function normalizeSourceId(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\\/g, "/").replace(/^\/+/, "");
  return trimmed.length > 0 ? trimmed.toLowerCase() : null;
}

export function isValidSequence(seq) {
  if (!Array.isArray(seq) || seq.length === 0) return false;
  const dim = seq[0]?.length ?? 0;
  if (dim === 0) return false;
  for (const frame of seq) {
    if (!Array.isArray(frame) || frame.length !== dim) return false;
    for (let i = 0; i < dim; i++) {
      if (!Number.isFinite(frame[i])) return false;
    }
  }
  return true;
}

export function isExcludedTemplate(template, query, exclusions = RECOGNITION_V3_CONFIG.exclusions) {
  if (!template || !query) return true;
  if (exclusions.bySourceId) {
    const tSource = normalizeSourceId(template.sourceId);
    const qSource = normalizeSourceId(query.sourceId);
    if (tSource && qSource && tSource === qSource) return true;
  }
  if (exclusions.byPath) {
    const tPath = normalizeSourceId(template.path);
    const qPath = normalizeSourceId(query.path);
    if (tPath && qPath && tPath === qPath) return true;
  }
  if (exclusions.byContentHash) {
    if (template.contentHash && query.contentHash && template.contentHash === query.contentHash) {
      return true;
    }
  }
  if (exclusions.bySignerId) {
    if (
      typeof template.signerId === "string" &&
      template.signerId.trim() &&
      typeof query.signerId === "string" &&
      query.signerId.trim() &&
      template.signerId.trim().toLowerCase() === query.signerId.trim().toLowerCase()
    ) {
      return true;
    }
  }
  return false;
}

export function filterConsistentPeers(eligibleList, k, distanceFn, pairCache) {
  if (eligibleList.length < 4) return eligibleList;

  const pairDist = (a, b) => {
    const key =
      a.cacheKey < b.cacheKey ? `${a.cacheKey}|${b.cacheKey}` : `${b.cacheKey}|${a.cacheKey}`;
    if (pairCache && pairCache.has(key)) return pairCache.get(key);
    const d = distanceFn(a.vector, b.vector);
    if (pairCache) pairCache.set(key, d);
    return d;
  };

  const peerMedians = eligibleList.map((tpl, idx) => {
    const dists = [];
    for (let j = 0; j < eligibleList.length; j++) {
      if (j === idx) continue;
      const d = pairDist(tpl, eligibleList[j]);
      if (Number.isFinite(d)) dists.push(d);
    }
    dists.sort((a, b) => a - b);
    const med = dists.length ? dists[Math.floor((dists.length - 1) / 2)] : Infinity;
    return { tpl, med };
  });

  const allMeds = peerMedians.map((p) => p.med).filter(Number.isFinite).sort((a, b) => a - b);
  if (allMeds.length < 4) return eligibleList;
  const globalMed = allMeds[Math.floor((allMeds.length - 1) / 2)];
  const cutoff = Math.max(globalMed * 1.45, globalMed + 0.12);

  const kept = peerMedians.filter((p) => p.med <= cutoff).map((p) => p.tpl);
  const minKeep = Math.max(k, 2);
  if (kept.length >= minKeep) return kept;
  return peerMedians
    .sort((a, b) => a.med - b.med || a.tpl.cacheKey.localeCompare(b.tpl.cacheKey))
    .slice(0, minKeep)
    .map((p) => p.tpl);
}

export function rankConcepts(query, templates, options = {}) {
  const {
    k = RECOGNITION_V3_CONFIG.matching.k,
    distanceFn = distance,
    selectionMode = RECOGNITION_V3_CONFIG.matching.selectionMode,
    pairCache = null,
    minCompetingClasses = RECOGNITION_V3_CONFIG.matching.minCompetingClasses,
    exclusions = RECOGNITION_V3_CONFIG.exclusions,
  } = options;

  if (!query || !isValidSequence(query.vector)) {
    return {
      status: "insufficient",
      reason: "invalid_query",
      ranked: [],
      fallbacksUsed: 0,
      excludedCount: 0,
      eligibleConceptCount: 0,
    };
  }
  if (!Array.isArray(templates) || templates.length === 0) {
    return {
      status: "insufficient",
      reason: "no_templates",
      ranked: [],
      fallbacksUsed: 0,
      excludedCount: 0,
      eligibleConceptCount: 0,
    };
  }

  const queryDim = query.vector[0].length;
  const eligibleByConcept = new Map();
  let excludedCount = 0;

  for (const tpl of templates) {
    if (isExcludedTemplate(tpl, query, exclusions)) {
      excludedCount++;
      continue;
    }
    if (!tpl.conceptId || !isValidSequence(tpl.vector) || tpl.vector[0].length !== queryDim) {
      continue;
    }
    let bucket = eligibleByConcept.get(tpl.conceptId);
    if (!bucket) {
      bucket = [];
      eligibleByConcept.set(tpl.conceptId, bucket);
    }
    bucket.push({
      ...tpl,
      cacheKey: tpl.contentHash || tpl.path || tpl.sourceId || String(bucket.length),
    });
  }

  if (eligibleByConcept.size < minCompetingClasses) {
    return {
      status: "insufficient",
      reason: "missing_competing_classes",
      ranked: [],
      fallbacksUsed: 0,
      excludedCount,
      eligibleConceptCount: eligibleByConcept.size,
    };
  }

  const byConcept = new Map();
  for (const [conceptId, eligibleList] of eligibleByConcept.entries()) {
    const activeList =
      selectionMode === "consistent"
        ? filterConsistentPeers(eligibleList, k, distanceFn, pairCache)
        : eligibleList;

    const scored = [];
    for (const tpl of activeList) {
      const d = distanceFn(tpl.vector, query.vector);
      if (!Number.isFinite(d) || d < 0) continue;
      scored.push({ distance: d, sourceId: tpl.sourceId ?? tpl.path ?? "" });
    }
    if (scored.length > 0) {
      byConcept.set(conceptId, scored);
    }
  }

  if (byConcept.size < minCompetingClasses) {
    return {
      status: "insufficient",
      reason: "missing_competing_classes",
      ranked: [],
      fallbacksUsed: 0,
      excludedCount,
      eligibleConceptCount: byConcept.size,
    };
  }

  const ranked = [];
  let fallbacksUsed = 0;
  for (const [conceptId, items] of byConcept.entries()) {
    items.sort((a, b) => a.distance - b.distance || a.sourceId.localeCompare(b.sourceId));
    const usedCount = Math.min(k, items.length);
    if (usedCount < k) fallbacksUsed++;
    let sum = 0;
    for (let i = 0; i < usedCount; i++) sum += items[i].distance;
    const score = sum / usedCount;
    ranked.push({
      conceptId,
      score,
      bestSingle: items[0].distance,
      usedCount,
      availableCount: items.length,
      fallbackToSingle: usedCount < k,
    });
  }

  ranked.sort(
    (a, b) =>
      a.score - b.score ||
      a.bestSingle - b.bestSingle ||
      a.conceptId.localeCompare(b.conceptId),
  );

  return {
    status: "ranked",
    reason: null,
    ranked,
    fallbacksUsed,
    excludedCount,
    eligibleConceptCount: byConcept.size,
  };
}

export function predictFromRanked(rankedResult, options = {}) {
  const {
    maxDistance = RECOGNITION_V3_CONFIG.matching.maxDistance,
    ratioLimit = RECOGNITION_V3_CONFIG.matching.ratioLimit,
    tieEpsilon = RECOGNITION_V3_CONFIG.matching.tieEpsilon,
  } = options;

  if (!rankedResult || rankedResult.status !== "ranked" || rankedResult.ranked.length < 2) {
    return {
      prediction: null,
      outcome: "insufficient",
      reason: rankedResult?.reason ?? "missing_competing_classes",
      bestConcept: null,
      bestDistance: Infinity,
      runnerUpConcept: null,
      runnerUpDistance: Infinity,
      ratio: Infinity,
    };
  }

  const [first, second] = rankedResult.ranked;
  if (!Number.isFinite(first.score) || !Number.isFinite(second.score)) {
    return {
      prediction: null,
      outcome: "insufficient",
      reason: "non_finite_distance",
      bestConcept: first.conceptId,
      bestDistance: first.score,
      runnerUpConcept: second.conceptId,
      runnerUpDistance: second.score,
      ratio: Infinity,
    };
  }

  const ratio = second.score > 0 ? first.score / second.score : Infinity;
  const base = {
    bestConcept: first.conceptId,
    bestDistance: first.score,
    runnerUpConcept: second.conceptId,
    runnerUpDistance: second.score,
    ratio,
  };

  if (Math.abs(first.score - second.score) <= tieEpsilon) {
    return { ...base, prediction: null, outcome: "abstained", reason: "tie" };
  }
  if (first.score > maxDistance) {
    return { ...base, prediction: null, outcome: "abstained", reason: "max_distance" };
  }
  if (first.score >= ratioLimit * second.score) {
    return { ...base, prediction: null, outcome: "abstained", reason: "ambiguous_ratio" };
  }

  return { ...base, prediction: first.conceptId, outcome: "predicted", reason: null };
}

export function matchMultiReference(query, templates, options = {}) {
  const rankedResult = rankConcepts(query, templates, options);
  const decision = predictFromRanked(rankedResult, options);
  return { ...rankedResult, ...decision };
}

export function buildConfusionMatrix(records, concepts = RECOGNITION_V3_CONFIG.concepts) {
  const rows = [...concepts, "other"];
  const cols = [...concepts, "abstained", "insufficient"];
  const matrix = {};
  for (const r of rows) {
    matrix[r] = {};
    for (const c of cols) matrix[r][c] = 0;
    matrix[r].total = 0;
  }

  for (const rec of records) {
    const rowKey = rec.expected && concepts.includes(rec.expected) ? rec.expected : "other";
    let colKey;
    if (rec.outcome === "insufficient") colKey = "insufficient";
    else if (!rec.prediction) colKey = "abstained";
    else colKey = rec.prediction;
    matrix[rowKey][colKey] = (matrix[rowKey][colKey] ?? 0) + 1;
    matrix[rowKey].total++;
  }

  for (const r of rows) {
    const sum = cols.reduce((acc, c) => acc + (matrix[r][c] ?? 0), 0);
    if (sum !== matrix[r].total) {
      throw new Error(`Confusion matrix row total mismatch for ${r}: ${sum} != ${matrix[r].total}`);
    }
  }
  return matrix;
}

export function summarizeRecords(records) {
  let targetTotal = 0;
  let targetCorrect = 0;
  let targetWrong = 0;
  let targetAbstained = 0;
  let targetInsufficient = 0;
  let controlTotal = 0;
  let controlFalseAccept = 0;
  let controlAbstained = 0;
  let controlInsufficient = 0;

  for (const rec of records) {
    if (rec.expected) {
      targetTotal++;
      if (rec.outcome === "insufficient") targetInsufficient++;
      else if (!rec.prediction) targetAbstained++;
      else if (rec.prediction === rec.expected) targetCorrect++;
      else targetWrong++;
    } else {
      controlTotal++;
      if (rec.outcome === "insufficient") controlInsufficient++;
      else if (!rec.prediction) controlAbstained++;
      else controlFalseAccept++;
    }
  }

  return {
    targetTotal,
    targetCorrect,
    targetWrong,
    targetAbstained,
    targetInsufficient,
    targetRecall: targetTotal > 0 ? targetCorrect / targetTotal : 0,
    controlTotal,
    controlFalseAccept,
    controlAbstained,
    controlInsufficient,
  };
}

export function sweepThresholds(rankedRecords, options = {}) {
  const { ratioLimit = RECOGNITION_V3_CONFIG.matching.ratioLimit } = options;
  const candidateThresholds = new Set([0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.6, 0.8, 1.0]);
  for (const rec of rankedRecords) {
    if (rec.rankedResult?.status === "ranked" && Number.isFinite(rec.rankedResult.ranked[0]?.score)) {
      const s = rec.rankedResult.ranked[0].score;
      candidateThresholds.add(Number(s.toFixed(4)));
      candidateThresholds.add(Number((s + 0.0001).toFixed(4)));
    }
  }
  const sorted = [...candidateThresholds].filter((t) => t > 0).sort((a, b) => a - b);

  const points = [];
  let prevKey = null;
  for (const maxDistance of sorted) {
    const evalRecs = rankedRecords.map((rec) => {
      const dec = predictFromRanked(rec.rankedResult, { maxDistance, ratioLimit });
      return { expected: rec.expected, ...dec };
    });
    const summary = summarizeRecords(evalRecs);
    const key = `${summary.targetCorrect}:${summary.targetWrong}:${summary.controlFalseAccept}`;
    if (key !== prevKey) {
      points.push({ maxDistance, ...summary });
      prevKey = key;
    }
  }
  return points;
}

export function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p));
  return sorted[idx];
}
