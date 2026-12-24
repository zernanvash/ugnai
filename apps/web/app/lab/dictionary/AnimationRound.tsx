"use client";

import { useEffect, useState } from "react";
import { HabiPlayer } from "../../components/HabiPlayer";
import type { PreviewWord } from "../../../lib/privateCatalog";
import { repairMotionClip } from "../../../lib/motion/repairMotionClip";
import type { MotionClip } from "../../../lib/motion/types";
import styles from "./preview.module.css";

function shuffle(words: PreviewWord[]) {
  const copy = [...words];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function AnimationRound({ words }: { words: PreviewWord[] }) {
  const [recall, setRecall] = useState(false);
  const [round, setRound] = useState<PreviewWord[]>([]);
  const [missed, setMissed] = useState<PreviewWord[]>([]);
  const [index, setIndex] = useState(0);
  const [choices, setChoices] = useState<PreviewWord[]>([]);
  const [answer, setAnswer] = useState("");
  const [clip, setClip] = useState<MotionClip | null>(null);
  const [error, setError] = useState(false);
  const pool = words.filter(w => w.variants.some(v => v.outputLocation));
  const current = round[index];
  const source = current?.variants.find(v => v.outputLocation);

  useEffect(() => {
    if (!source?.outputLocation) return;
    const controller = new AbortController();
    fetch("/api/lab/sign-library/clip?path="+encodeURIComponent(source.outputLocation), {signal:controller.signal})
      .then(async response => {
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!controller.signal.aborted) setClip(repairMotionClip(data.clip).clip);
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [source]);

  function show(set: PreviewWord[], i: number) {
    setClip(null);
    setError(false);
    setAnswer("");
    setIndex(i);
    const target = set[i];
    if (target) {
      const others = pool.filter(w => w.title !== target.title && (!target.fil || w.fil !== target.fil));
      setChoices(shuffle([target,...shuffle(others).slice(0,2)]));
    }
  }
  function start(set: PreviewWord[]) {
    setRound(set);
    setMissed([]);
    show(set,0);
  }
  function newRound(hideOptions: boolean) {
    setRecall(hideOptions);
    const set = shuffle(pool).slice(0,5).map(word => {
      const available = word.variants.filter(v => v.outputLocation);
      return {...word, variants:[available[Math.floor(Math.random()*available.length)]]};
    });
    start(set);
  }
  if (pool.length < 2) return <p>Choose a set with at least two available animations.</p>;
  if (!current) return <div>
    <p role="status">{round.length ? "Round complete. " : ""}{missed.length ? missed.length+" to revisit." : "Watch Habi and choose the matching source label."}</p>
    <div className={styles.tools}>
      {missed.length > 0 && <button onClick={() => start(missed)}>Retry missed</button>}
      <button onClick={() => newRound(false)}>{round.length ? "New round" : "Start round"}</button>
      <button onClick={() => newRound(true)}>Guess before seeing choices</button>
    </div>
  </div>;
  return <div className={styles.detail}>
    <div>
      {clip && source ? <HabiPlayer compact key={source.id} reference={clip} conceptId={source.id} english="Mystery animation" filipino=""/>
        : <p role="status">{error ? "Animation unavailable. Skip to continue." : "Preparing animation…"}</p>}
    </div>
    <section>
      <p>Animation {index+1} of {round.length}</p>
      <h2>Which label goes with this clip?</h2>
      {recall && !answer ? <button className="btn-secondary" disabled={!clip}
        onClick={() => setAnswer("revealed")}>Reveal label</button> : !recall && <div className={styles.choices}>
        {choices.map(w => <button key={w.key} disabled={!clip || !!answer} aria-pressed={answer === w.key}
          onClick={() => {
            setAnswer(w.key);
            if (w.key !== current.key) setMissed([...missed,current]);
          }}>{w.title} <span lang="fil">{w.fil}</span></button>)}
      </div>}
      <p role="status">{answer && <>
        {!recall && (answer === current.key ? "Label matched. " : "Revisit this clip. ")}
        {source?.sourceDataset} / {source?.sourceLabel}
        {current.fil && <span lang="fil"> &middot; {current.fil}</span>}
      </>}</p>
      {recall && answer && <button className="btn-secondary" disabled={missed.includes(current)}
        onClick={() => setMissed([...missed,current])}>{missed.includes(current) ? "Added to retry" : "Revisit this clip"}</button>}
      {(answer || error) && <button className="btn-primary" onClick={() => show(round,index+1)}>
        {error ? "Skip" : index+1 === round.length ? "Finish" : "Next animation"}
      </button>}
    </section>
  </div>;
}
