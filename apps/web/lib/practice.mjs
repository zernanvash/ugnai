// A shared Manila calendar day keeps streaks consistent across devices.
export function practiceDay(now = Date.now()) {
  return Math.floor((now + 8 * 3600000) / 86400000);
}

// A lesson keeps its own cards while the most recent practice day applies to the unit.
export function withUnitStreak(current, records) {
  let latest = current;
  for (const record of records) {
    if (record?.practice && (!latest || record.practice.day > latest.day)) latest = record.practice;
  }
  return latest ? { ...latest, cards: current?.cards ?? {} } : null;
}

export function finishRound(previous, attempted, missed, day = practiceDay()) {
  const cards = { ...previous?.cards };
  for (const id of new Set(attempted)) {
    const old = cards[id];
    if (missed.includes(id)) {
      cards[id] = { level: 0, due: day };
    } else if (!old || old.due <= day) {
      const level = Math.min((old?.level ?? 0) + 1, 4);
      cards[id] = { level, due: day + [0, 1, 3, 7, 14][level] };
    }
  }
  const gap = day - previous?.day;
  const streak = gap === 0 ? previous.streak : gap === 1 ? previous.streak + 1 : 1;
  return { cards, day, streak, longest: Math.max(streak, previous?.longest ?? 0) };
}

export function courseSummary(path, records, day = practiceDay()) {
  const saved = new Map(records.map(r => [r.lessonId, r]));
  const complete = item => item.available && saved.get(item.id)?.completionsCount > 0;
  const groups = new Set(path.map(item => item.unit));
  const units = [...groups].filter(unit => path.filter(item => item.unit === unit).every(complete)).length;
  const completed = path.filter(complete).length;
  let due = 0;
  let oldest = Infinity;
  let review, resume, next;
  for (const item of path) {
    if (!item.available) continue;
    const record = saved.get(item.id);
    if (!complete(item)) {
      next ??= item;
      if (record?.exploredConceptIds?.length) resume ??= item;
    }
    for (const card of Object.values(record?.practice?.cards ?? {})) {
      if (card.due <= day) {
        due++;
        if (card.due < oldest) {
          oldest = card.due;
          review = item;
        }
      }
    }
  }
  return { completed, units, due, target: review ?? resume ?? next };
}
