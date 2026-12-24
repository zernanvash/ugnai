"use client";

import { useCallback, useEffect, useState } from "react";
import {
  clearRecentWords,
  createEmptyMyWordsState,
  loadMyWordsState,
  recordActivityOutcome,
  recordViewedWord,
  saveMyWordsState,
  toggleSavedWord,
} from "../../lib/encyclopedia.mjs";

export type MyWordsState = ReturnType<typeof createEmptyMyWordsState>;

function getBrowserStorage(): Storage | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function useMyWords(authEnabled: boolean) {
  const [scope, setScope] = useState("guest");
  const [state, setState] = useState<MyWordsState>(createEmptyMyWordsState);
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [hydrated, setHydrated] = useState(false);

  const loadForScope = useCallback((nextScope: string) => {
    const res = loadMyWordsState(getBrowserStorage(), nextScope);
    setScope(nextScope);
    setState(res.state);
    setStorageAvailable(res.storageAvailable);
    setHydrated(true);
  }, []);

  const refreshScope = useCallback(async () => {
    // Load guest state immediately from localStorage so controls are responsive without waiting on network
    loadForScope("guest");
    if (!authEnabled) return;
    try {
      const res = await fetch("/api/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const label = typeof data?.display_name === "string" && data.display_name.trim()
          ? `account:${data.display_name.trim()}`
          : "account:signed-in";
        loadForScope(label);
      }
    } catch {
      // Keep guest scope when offline or unauthenticated
    }
  }, [authEnabled, loadForScope]);

  useEffect(() => {
    void refreshScope();
    const onAccountChange = () => {
      void refreshScope();
    };
    window.addEventListener("ugnai-account-changed", onAccountChange);
    return () => window.removeEventListener("ugnai-account-changed", onAccountChange);
  }, [refreshScope]);

  const updateState = useCallback(
    (updater: (prev: MyWordsState) => MyWordsState) => {
      setState((prev) => {
        const next = updater(prev);
        const persisted = saveMyWordsState(getBrowserStorage(), scope, next);
        setStorageAvailable(persisted.saved);
        return persisted.state;
      });
    },
    [scope],
  );

  const toggleSave = useCallback(
    (conceptId: string) => {
      updateState((prev) => toggleSavedWord(prev, conceptId));
    },
    [updateState],
  );

  const recordView = useCallback(
    (conceptId: string) => {
      updateState((prev) => recordViewedWord(prev, conceptId));
    },
    [updateState],
  );

  const recordOutcome = useCallback(
    (opts: { attemptedIds: string[]; missedIds: string[]; roundKey?: string }) => {
      updateState((prev) => recordActivityOutcome(prev, opts));
    },
    [updateState],
  );

  const clearRecents = useCallback(() => {
    updateState((prev) => clearRecentWords(prev));
  }, [updateState]);

  return {
    scope,
    state,
    storageAvailable,
    hydrated,
    isSaved: (id: string) => Boolean(state.saved[id]),
    toggleSave,
    recordView,
    recordOutcome,
    clearRecents,
    refreshScope,
  };
}
