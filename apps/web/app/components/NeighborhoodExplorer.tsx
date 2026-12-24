"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { List, Map as MapIcon } from "lucide-react";
import { NEIGHBORHOOD_PLACES } from "../../lib/neighborhood.mjs";

export type PlaceSummary = {
  id: string;
  nameFil: string;
  nameEn: string;
  categoryFil: string;
  categoryEn: string;
  description: string;
  accent: string;
  badgeNote: string;
  pilotReadyConceptIds: string[];
};

// Each landmark stays attached to its button when the street wraps on phones.
function Landmark({ id }: { id: string }) {
  const market = id === "palengke";
  const school = id === "paaralan";
  return (
    <svg viewBox="0 0 144 88" aria-hidden="true" className="landmark">
      <ellipse cx="72" cy="78" rx="59" ry="5" fill="var(--land-shadow)" />
      <g fill="var(--leaf)">
        <circle cx="29" cy="66" r="12" /><circle cx="16" cy="71" r="7" />
        <circle cx="115" cy="64" r="14" /><circle cx="129" cy="70" r="8" />
      </g>
      <g stroke="var(--branch)" strokeWidth="2.5" strokeLinecap="round" fill="none">
        <path d="M24 74Q24 49 17 38" />
        <path stroke="var(--pine)" strokeWidth="6" d="M6 47Q16 30 34 41M17 38Q9 30 5 34M17 37Q21 27 29 30" />
      </g>
      {id === "bakuran" ? <>
        <path d="M72 78V41M72 62L51 41M72 53L90 39" stroke="var(--branch)" strokeWidth="8" />
        <g fill="currentColor"><circle cx="50" cy="35" r="22" /><circle cx="74" cy="26" r="25" /><circle cx="95" cy="37" r="21" /></g>
        <circle cx="57" cy="26" r="18" fill="var(--leaf)" />
        {[46, 69, 89, 101].map((x,i) => <circle key={x} cx={x} cy={[37,19,41,30][i]} r="4" fill="var(--sun)" />)}
        <path d="M88 68h38m-32-7v15m12-15v15m12-15v15" stroke="var(--cream)" strokeWidth="5" strokeLinecap="round" />
      </> : id === "plasa" ? <>
        <path d="M3 16Q72 47 141 16" stroke="var(--pine)" fill="none" />
        <path d="M9 19l4 11 7-7M116 25l7 8 3-11" fill="var(--coral)" />
        <path d="M24 24l4 10 7-7M130 20l6 8 3-11" fill="var(--sun)" />
        <path d="M72 25V5l18 6-18 5" stroke="var(--coral)" fill="var(--coral)" strokeWidth="2" />
        <rect x="35" y="40" width="74" height="33" fill="var(--cream)" />
        {[43,66,89].map(x => <path key={x} d={`M${x} 71V55a7 7 0 0 1 14 0v16`} fill="var(--pine)" />)}
        <path d="M22 42L72 17l50 25Z" fill="currentColor" />
        <path d="M72 17l25 25H47Z" fill="var(--leaf)" />
        <path d="M31 71h82v6H31Z" fill="var(--branch)" /><path d="M54 73h36v6H54Z" fill="var(--cream)" />
      </> : market || id === "tindahan" ? <>
        <rect x="33" y="34" width="78" height="43" rx="3" fill="var(--cream)" />
        <path d="M39 39h66v25H39z" fill="var(--pine)" />
        <path d="M24 38l12-20h72l12 20Z" fill="currentColor" />
        {Array.from({length: 8}, (_,i) => <path key={i}
          d={`M${36+i*9} 18h9L${36+i*12} 38a6 6 0 0 1-12 0Z`}
          fill={i%2 ? "var(--cream)" : "currentColor"} />)}
        {[48,64,80,96].map((x,i) => <rect key={x} x={x-6} y={market ? 52 : 48+i%2*4}
          width={market ? 13 : 10} height={market ? 13 : 16} rx={market ? 7 : 2}
          fill={["var(--coral)", "var(--sun)", "var(--leaf)", "var(--cream)"][i]} />)}
        <rect x="30" y="62" width="84" height="6" rx="2" fill="currentColor" />
      </> : <>
        {school && <><path d="M122 64V9" stroke="var(--branch)" strokeWidth="2" />
          <path d="M123 10h19v12h-19z" fill="var(--sea)" /><path d="M123 16h19v6h-19z" fill="var(--coral)" />
          <path d="M123 10l8 6-8 6Z" fill="white" /></>}
        <rect x="33" y="37" width="78" height="40" rx="2" fill="var(--cream)" />
        <path d="M23 41L72 9l49 32Z" fill="currentColor" />
        <path d="M23 41L72 9 53 41Z" fill="var(--ink)" opacity=".14" />
        <rect x="63" y="49" width="18" height="28" rx="2" fill="var(--branch)" />
        {[40,88].map(x=><g key={x}><rect x={x} y="49" width="16" height="15" rx="1" fill="var(--sea)" />
          <path d={`M${x+8} 49v15m-8-8h16`} stroke="var(--cream)" /></g>)}
        {school && <><circle cx="72" cy="29" r="9" fill="white" /><path d="M72 23v6l4 2" stroke="var(--ink)" fill="none" strokeWidth="2" /></>}
      </>}
    </svg>
  );
}

export function NeighborhoodExplorer({
  preview,
  counts = {},
}: {
  preview: boolean;
  counts?: Record<string, number>;
}) {
  const router = useRouter();
  const viewMode = useSearchParams().get("view") === "list" ? "list" : "map";
  const setViewMode = (view: string) => router.replace("/?view=" + view + (preview ? "&fixture=1" : ""), { scroll: false });
  const places = NEIGHBORHOOD_PLACES as PlaceSummary[];


  return (
    <section
      className="neighborhood-panel"
      aria-labelledby="neighborhood-heading"
    >
      <div className="neighborhood-header">
        <h2 id="neighborhood-heading">Explore the barangay</h2>
        <div className="neighborhood-controls">
          <div
            className="view-toggle"
            role="group"
            aria-label="Neighborhood view mode"
          >
            <button
              type="button"
              className="view-toggle-btn"
              aria-pressed={viewMode === "map"}
              onClick={() => setViewMode("map")}
            >
              <MapIcon size={16} aria-hidden="true" />
              <span>Map</span>
            </button>
            <button
              type="button"
              className="view-toggle-btn"
              aria-pressed={viewMode === "list"}
              onClick={() => setViewMode("list")}
            >
              <List size={16} aria-hidden="true" />
              <span>List</span>
            </button>
          </div>

        </div>
      </div>

      <div className={viewMode === "map" ? "barangay-street" : "barangay-list"}
        role="group" aria-label="Neighborhood places">
        {places.map(place => (
          <Link key={place.id} href={"/dictionary?place=" + place.id + "&view=" + viewMode + (preview ? "&fixture=1" : "")}
            className={viewMode === "map" ? "place-hotspot" : "place-card"}
            style={{ color: place.accent }}
            >
            {viewMode === "map" && <Landmark id={place.id} />}
            <strong lang="fil">{place.nameFil}</strong>
            <span lang="fil">{place.categoryFil}</span>
            {viewMode === "list" && (
              <small>
                {place.categoryEn}
                {typeof counts[place.id] === "number" ? ` · ${counts[place.id]} words` : ""}
              </small>
            )}
          </Link>
        ))}
      </div>
    </section>
  );
}
