"use client";
import { useState, useEffect, useRef } from "react";

export default function Account({
  open,
  close,
}: {
  open: boolean;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [token, setToken] = useState("");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) ref.current?.showModal();
    else ref.current?.close();
  }, [open]);

  // Restore HttpOnly cookie session across reloads when dialog opens
  useEffect(() => {
    if (!open || signedIn) return;
    let active = true;
    fetch("/api/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setName(data.display_name ?? "");
        setSignedIn(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, signedIn]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute(
      "value",
    );
    setBusy(true);
    setMessage("");
    try {
      if (action === "logout") {
        await fetch("/api/account", {
          method: "POST",
          headers: token
            ? { Authorization: "Bearer " + token, "Content-Type": "application/json" }
            : { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "logout" }),
        });
        setToken("");
        setSignedIn(false);
        setName("");
        return;
      }
      let access = token;
      if (!signedIn) {
        const res = await fetch("/api/account", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...Object.fromEntries(new FormData(form)),
            action,
          }),
        });
        if (!res.ok) throw Error();
        access = (await res.json()).access_token || "";
        form.reset();
        if (!access) {
          setMessage("Check your email to confirm your account.");
          return;
        }
      }
      const res = await fetch("/api/me", {
        method: signedIn ? "PATCH" : "GET",
        headers: access ? { Authorization: "Bearer " + access } : undefined,
        body: signedIn ? JSON.stringify({ display_name: name }) : undefined,
      });
      if (!res.ok) {
        if (res.status === 401) {
          setToken("");
          setSignedIn(false);
        }
        throw Error();
      }
      setName((await res.json()).display_name ?? "");
      if (signedIn) setMessage("Profile saved.");
      if (access) setToken(access);
      setSignedIn(true);
    } catch {
      setMessage("Account request failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} onClose={close} aria-label="Account">
      <div className="bar">
        <h3>{signedIn ? "Profile" : "Account"}</h3>
        <button type="button" onClick={close}>
          Close
        </button>
      </div>
      <form onSubmit={submit}>
        {signedIn ? (
          <>
            <label>
              Display name
              <input
                key="profile-display-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={60}
              />
            </label>
            <button value="save" disabled={busy}>
              Save profile
            </button>
            <button value="logout" formNoValidate disabled={busy}>
              Sign out
            </button>
          </>
        ) : (
          <>
            <label>
              Email
              <input
                key="auth-email"
                name="email"
                type="email"
                autoComplete="email"
                required
              />
            </label>
            <label>
              Password
              <input
                key="auth-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
            <button value="login" disabled={busy}>
              Sign in
            </button>
            <button value="signup" disabled={busy}>
              Create account
            </button>
          </>
        )}
        <p role="status">{message}</p>
      </form>
    </dialog>
  );
}
