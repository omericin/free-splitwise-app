"use client";

import React, { useState } from "react";
import { useStore } from "@/lib/store";
import { Button, Field, inputCls } from "./ui";
import { BottomNav } from "./nav";

export function AuthScreen() {
  const { cloud } = useStore();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    const result =
      mode === "signin"
        ? await cloud.signIn(email, password)
        : await cloud.signUp(name, email, password);
    setBusy(false);
    if (!result.ok) setError(result.error ?? "Bir hata oluştu");
  };

  return (
    <div className="fixed inset-0 z-[60] bg-emerald-600 dark:bg-emerald-700 flex flex-col items-center justify-center px-8 text-white overflow-y-auto py-10">
      <div className="text-6xl mb-4">💸</div>
      <h1 className="text-3xl font-bold tracking-tight">Free Splitwise</h1>
      <p className="mt-2 text-center text-emerald-100 max-w-xs">
        Masrafları paylaş, borçları basitleştir, dostluklar bozulmasın.
      </p>

      <div className="mt-8 w-full max-w-sm space-y-3">
        <div className="flex rounded-xl bg-white/15 p-1">
          {(
            [
              ["signin", "Giriş Yap"],
              ["signup", "Kayıt Ol"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => {
                setMode(id);
                setError(null);
              }}
              className={`flex-1 h-9 rounded-lg text-sm font-semibold transition-colors ${
                mode === id ? "bg-white text-emerald-700" : "text-emerald-100"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === "signup" && (
          <Field label="Adın">
            <input
              className={`${inputCls} !bg-white/15 !text-white placeholder:text-emerald-200/70`}
              placeholder="örn. Ali"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
        )}
        <Field label="E-posta">
          <input
            className={`${inputCls} !bg-white/15 !text-white placeholder:text-emerald-200/70`}
            type="email"
            autoComplete="email"
            placeholder="ornek@mail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field label="Şifre">
          <input
            className={`${inputCls} !bg-white/15 !text-white placeholder:text-emerald-200/70`}
            type="password"
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
          />
        </Field>

        {error && (
          <p className="rounded-lg bg-red-500/20 px-3 py-2 text-sm font-medium text-white">
            {error}
          </p>
        )}

        <Button
          className="w-full !bg-white !text-emerald-700"
          disabled={
            busy ||
            !email.trim() ||
            !password ||
            (mode === "signup" && !name.trim())
          }
          onClick={submit}
        >
          {busy ? "Bağlanıyor…" : mode === "signin" ? "Giriş Yap" : "Hesap Oluştur"}
        </Button>

        {cloud.status === "offline" && (
          <p className="text-center text-xs text-emerald-100/80">
            Bağlantı yok — internet geldiğinde tekrar dene.
          </p>
        )}
      </div>
    </div>
  );
}

export function Toasts() {
  const { toasts, dismissToast } = useStore();
  return (
    <div className="fixed top-3 inset-x-0 z-[70] flex flex-col items-center gap-2 px-4 pointer-events-none">
      {toasts.map((t) => (
        <button
          key={t.id}
          onClick={() => dismissToast(t.id)}
          className="pointer-events-auto w-full max-w-sm rounded-xl bg-zinc-900/95 dark:bg-zinc-100/95 text-white dark:text-zinc-900 px-4 py-3 shadow-lg text-left animate-[slideIn_.2s_ease-out]"
        >
          <p className="text-sm font-semibold">{t.title}</p>
          {t.body && <p className="text-xs opacity-80 mt-0.5">{t.body}</p>}
        </button>
      ))}
    </div>
  );
}

export function AppChrome({ children }: { children: React.ReactNode }) {
  const { db, ready } = useStore();

  if (!ready) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-screen">
        <div className="animate-pulse text-zinc-400">Yükleniyor…</div>
      </div>
    );
  }

  const hasUser = !!db.currentUserId && db.users.some(
    (u) => u.id === db.currentUserId && !u.deletedAt,
  );

  return (
    <>
      {!hasUser && <AuthScreen />}
      <div className="flex-1 pb-20 pt-safe">{children}</div>
      <Toasts />
      {hasUser && <BottomNav />}
    </>
  );
}
