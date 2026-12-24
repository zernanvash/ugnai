import Link from "next/link";
import { Camera } from "lucide-react";
import { SignPlayer, type Clip } from "./SignPlayer";
import { HabiPlayer } from "./HabiPlayer";
import { SaveWordButton } from "./SaveWordButton";

export type EntryDetailData = {
  id: string;
  english: string;
  filipino: string;
  category: string;
  definition: string;
  placeId?: string | null;
  pilotPractice?: boolean;
  pilot?: {
    watch?: {
      publicEnabled: boolean;
      privatePilotEnabled: boolean;
    };
    practice?: {
      publicAssessmentEnabled: boolean;
      experimentalPilotEnabled: boolean;
    };
  } | null;
  clips: Clip[];
};

export function EntryDetail({
  entry,
  suffix,
  auth = false,
  preview = false,
}: {
  entry: EntryDetailData;
  suffix: string;
  auth?: boolean;
  preview?: boolean;
}) {
  const pilot = process.env.NODE_ENV !== "production" && entry.pilot?.watch?.privatePilotEnabled;
  const demonstrations = <SignPlayer english={entry.english} filipino={entry.filipino} clips={entry.clips} />;
  return <article className="sign-page">
    <div className="sign-meaning">
      <p className="eyebrow">{entry.category}</p>
      <h1 id="detail-heading">{entry.english} <span lang="fil">{entry.filipino}</span></h1>
      <p className="definition">{entry.definition}</p>
      <div className="sign-actions">
        <SaveWordButton conceptId={entry.id} english={entry.english} auth={auth} preview={preview} />
        {pilot && entry.pilotPractice && <Link prefetch={false} className="btn-primary try-camera-btn"
          href={"/practice/" + encodeURIComponent(entry.id) + suffix}>
          <Camera size={18} aria-hidden />Try it on camera
        </Link>}
      </div>
      <p className="sample-note">Sample entry &middot; Simulated reviews</p>
    </div>
    <section className="sign-media" aria-label="Sign demonstrations">
      {pilot ? <>
        <HabiPlayer conceptId={entry.id} english={entry.english} filipino={entry.filipino} />
        <details>
          <summary>Other demonstrations ({entry.clips.length})</summary>
          {demonstrations}
        </details>
      </> : <>
        <h2>Demonstrations</h2>
        {demonstrations}
        <p className="sample-note">Browse only. Camera practice is unavailable for this sign.</p>
      </>}
    </section>
  </article>;
}
