"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Bookmark, BookOpen, CircleUserRound, Compass, GraduationCap, Link2 } from "lucide-react";
import Account from "../account";

export function SiteHeader({ active, preview, auth, onAccountClose }: {
  active: "Explore" | "Dictionary" | "My words" | "Learn" | "Practice";
  preview: boolean;
  auth: boolean;
  onAccountClose?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const suffix = preview ? "?fixture=1" : "";
  return <>
    <a href={active === "Learn" ? "#learn-main" : "#main-content"} className="skip-link">Skip to content</a>
    <header className="site-header dictionary-header">
      <div className="wrap bar">
        <Link href={"/" + suffix} className="brand" aria-label="UGN.AI home">
          <span className="brand-mark"><Link2 size={20} aria-hidden /></span>
          <span>UGN.AI</span>
        </Link>
        <nav className="site-nav" aria-label="Primary">
          {([
            ["Explore", "/", Compass],
            ["Dictionary", "/dictionary", BookOpen],
            ["My words", "/my-words", Bookmark],
            ["Learn", "/learn", GraduationCap],
          ] as const).map(([name, path, Icon]) => (
            <Link key={path} href={path + suffix} className="nav-link"
              aria-current={active === name ? "page" : undefined}>
              <Icon size={17} aria-hidden />{name}
              {name === "Learn" && <span className="nav-dev-badge">Under development</span>}
            </Link>
          ))}
        </nav>
        {auth && <button type="button" ref={trigger} className="account-trigger" aria-label="Account"
          onClick={() => setOpen(true)}>
          <CircleUserRound size={19} aria-hidden /><span>Account</span>
        </button>}
      </div>
    </header>
    {auth && <Account open={open} close={() => {
      setOpen(false);
      window.dispatchEvent(new Event("ugnai-account-changed"));
      onAccountClose?.();
      requestAnimationFrame(() => trigger.current?.focus());
    }} />}
  </>;
}
