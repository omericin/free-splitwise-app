"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { DB, ID } from "./types";
import { emptyDB, loadDB, saveDB, resetDB } from "./db";
import { eventTypeForAction, materializeRecurring } from "./actions";
import {
  CloudError,
  clearSession,
  fetchCloudDoc,
  fromCloud,
  isCloudEnabled,
  loadSession,
  pushCloudDoc,
  saveSession,
  signInFromDoc,
  signUpToDoc,
  toCloud,
} from "./cloud";
import type { Session } from "./cloud";

export interface Toast {
  id: string;
  title: string;
  body?: string;
}

export type CloudStatus = "idle" | "syncing" | "offline" | "error";

export interface ActionResult {
  ok: boolean;
  error?: string;
}

export interface CloudValue {
  enabled: boolean;
  session: Session | null;
  status: CloudStatus;
  lastSyncAt: number | null;
  signIn: (email: string, password: string) => Promise<ActionResult>;
  signUp: (name: string, email: string, password: string) => Promise<ActionResult>;
  signOut: () => void;
  pullNow: () => Promise<ActionResult>;
  pushNow: () => Promise<ActionResult>;
}

interface StoreValue {
  db: DB;
  ready: boolean;
  mutate: (fn: (draft: DB) => void) => void;
  cloud: CloudValue;
  toasts: Toast[];
  pushToast: (title: string, body?: string) => void;
  dismissToast: (id: string) => void;
}

const StoreContext = createContext<StoreValue | null>(null);

const PUSH_DEBOUNCE_MS = 2000;

function errorMessage(e: unknown): string {
  if (e instanceof CloudError) return e.message;
  return "Beklenmeyen bir hata oluştu";
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<DB>(() => emptyDB());
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<CloudStatus>("idle");
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dbRef = useRef(db);
  const sessionRef = useRef<Session | null>(null);
  const pushTimerRef = useRef<number | null>(null);

  useEffect(() => {
    dbRef.current = db;
  }, [db]);

  const applyPulledDoc = useCallback((userId: ID, doc: Awaited<ReturnType<typeof fetchCloudDoc>>) => {
    const next = fromCloud(doc, userId);
    materializeRecurring(next);
    dbRef.current = next;
    setDb(next);
    saveDB(next);
    setLastSyncAt(Date.now());
    setStatus("idle");
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(async () => {
      const local = loadDB();
      const sess = isCloudEnabled() ? loadSession() : null;
      sessionRef.current = sess;
      setSession(sess);

      if (sess) {
        setStatus("syncing");
        try {
          const doc = await fetchCloudDoc();
          applyPulledDoc(sess.userId, doc);
        } catch {
          if (local && local.currentUserId === sess.userId) {
            const count = materializeRecurring(local);
            if (count > 0) saveDB(local);
            dbRef.current = local;
            setDb(local);
          }
          setStatus("offline");
        }
      } else if (local) {
        const count = materializeRecurring(local);
        if (count > 0) saveDB(local);
        dbRef.current = local;
        setDb(local);
      }
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [applyPulledDoc]);

  const doPush = useCallback(async (): Promise<ActionResult> => {
    const sess = sessionRef.current;
    if (!sess || !isCloudEnabled()) return { ok: false, error: "Oturum yok" };
    setStatus("syncing");
    try {
      await pushCloudDoc(toCloud(dbRef.current));
      setLastSyncAt(Date.now());
      setStatus("idle");
      return { ok: true };
    } catch (e) {
      setStatus("offline");
      return { ok: false, error: errorMessage(e) };
    }
  }, []);

  const schedulePush = useCallback(() => {
    if (!sessionRef.current || !isCloudEnabled()) return;
    if (pushTimerRef.current !== null) window.clearTimeout(pushTimerRef.current);
    pushTimerRef.current = window.setTimeout(() => {
      pushTimerRef.current = null;
      void doPush();
    }, PUSH_DEBOUNCE_MS);
  }, [doPush]);

  const mutate = useCallback(
    (fn: (draft: DB) => void) => {
      const draft = structuredClone(dbRef.current);
      fn(draft);
      dbRef.current = draft;
      saveDB(draft);
      setDb(draft);
      schedulePush();
    },
    [schedulePush],
  );

  const signIn = useCallback(
    async (email: string, password: string): Promise<ActionResult> => {
      if (!isCloudEnabled()) return { ok: false, error: "Bulut yapılandırması eksik" };
      setStatus("syncing");
      try {
        const doc = await fetchCloudDoc();
        const user = await signInFromDoc(doc, { email, password });
        const sess: Session = { userId: user.id, email: user.email ?? email };
        saveSession(sess);
        sessionRef.current = sess;
        setSession(sess);
        applyPulledDoc(user.id, doc);
        return { ok: true };
      } catch (e) {
        setStatus("error");
        return { ok: false, error: errorMessage(e) };
      }
    },
    [applyPulledDoc],
  );

  const signUp = useCallback(
    async (name: string, email: string, password: string): Promise<ActionResult> => {
      if (!isCloudEnabled()) return { ok: false, error: "Bulut yapılandırması eksik" };
      setStatus("syncing");
      try {
        const doc = await fetchCloudDoc();
        const { doc: nextDoc, user } = await signUpToDoc(doc, { name, email, password });
        await pushCloudDoc(nextDoc);
        const sess: Session = { userId: user.id, email: user.email ?? email };
        saveSession(sess);
        sessionRef.current = sess;
        setSession(sess);
        applyPulledDoc(user.id, nextDoc);
        return { ok: true };
      } catch (e) {
        setStatus("error");
        return { ok: false, error: errorMessage(e) };
      }
    },
    [applyPulledDoc],
  );

  const signOut = useCallback(() => {
    if (pushTimerRef.current !== null) {
      window.clearTimeout(pushTimerRef.current);
      pushTimerRef.current = null;
    }
    clearSession();
    resetDB();
    sessionRef.current = null;
    setSession(null);
    const fresh = emptyDB();
    dbRef.current = fresh;
    setDb(fresh);
    window.location.reload();
  }, []);

  const pullNow = useCallback(async (): Promise<ActionResult> => {
    const sess = sessionRef.current;
    if (!sess || !isCloudEnabled()) return { ok: false, error: "Oturum yok" };
    setStatus("syncing");
    try {
      const doc = await fetchCloudDoc();
      applyPulledDoc(sess.userId, doc);
      return { ok: true };
    } catch (e) {
      setStatus("offline");
      return { ok: false, error: errorMessage(e) };
    }
  }, [applyPulledDoc]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (title: string, body?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, title, body }]);
      window.setTimeout(() => dismissToast(id), 4000);
    },
    [dismissToast],
  );

  const cloud = useMemo<CloudValue>(
    () => ({
      enabled: isCloudEnabled(),
      session,
      status,
      lastSyncAt,
      signIn,
      signUp,
      signOut,
      pullNow,
      pushNow: doPush,
    }),
    [session, status, lastSyncAt, signIn, signUp, signOut, pullNow, doPush],
  );

  const value = useMemo(
    () => ({ db, ready, mutate, cloud, toasts, pushToast, dismissToast }),
    [db, ready, mutate, cloud, toasts, pushToast, dismissToast],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used within StoreProvider");
  return ctx;
}

export function useCurrentUser() {
  const { db } = useStore();
  return db.users.find((u) => u.id === db.currentUserId && !u.deletedAt) ?? null;
}

export type UserOrDeleted = import("./types").User | null;

export function useUserLookup() {
  const { db } = useStore();
  return useCallback(
    (id: ID | undefined | null): UserOrDeleted => {
      if (!id) return null;
      const user = db.users.find((u) => u.id === id);
      if (!user) return null;
      return user.deletedAt ? { ...user, name: "Silinmiş üye" } : user;
    },
    [db.users],
  );
}

export function notifyEvent(
  store: StoreValue,
  action: Parameters<typeof eventTypeForAction>[0],
  actorId: ID,
  title: string,
  body?: string,
) {
  const { db, pushToast } = store;
  const me = db.currentUserId;
  if (!me || actorId === me) return;
  const eventType = eventTypeForAction(action);
  if (!eventType) return;
  const prefs = db.notificationPrefs[me];
  if (prefs && prefs[eventType] === false) return;
  pushToast(title, body);

  if (
    typeof window !== "undefined" &&
    "Notification" in window &&
    Notification.permission === "granted"
  ) {
    try {
      new Notification(title, { body });
    } catch {}
  }
}

export function requestNotificationPermission(): Promise<NotificationPermission> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return Promise.resolve("denied");
  }
  return Notification.requestPermission();
}
