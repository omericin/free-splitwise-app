"use client";

import { use, useState } from "react";
import { useStore } from "@/lib/store";
import { ActionError, createUser, joinByCode, resolveInvite } from "@/lib/actions";
import { AvatarStack } from "@/components/avatar";
import { Button, Card, Field, inputCls } from "@/components/ui";
import { PageHeader } from "@/components/nav";
import type { User } from "@/lib/types";

export default function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const { db, mutate } = useStore();
  const me = db.currentUserId!;
  const [newName, setNewName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [joined, setJoined] = useState(false);

  const group = resolveInvite(db, code);
  const members: User[] = group
    ? db.memberships
        .filter((m) => m.groupId === group.id)
        .map((m) => db.users.find((u) => u.id === m.userId))
        .filter((u): u is User => !!u && !u.deletedAt)
    : [];

  const alreadyMember = group ? db.memberships.some((m) => m.groupId === group.id && m.userId === me) : false;

  const join = () => {
    setError(null);
    try {
      mutate((d) => {
        if (!db.users.some((u) => u.id === d.currentUserId)) return;
        joinByCode(d, code, d.currentUserId!);
      });
      setJoined(true);
    } catch (e) {
      setError(e instanceof ActionError ? e.message : "Hata");
    }
  };

  const joinAsNew = () => {
    setError(null);
    if (!newName.trim()) return;
    try {
      let newId = "";
      mutate((d) => {
        const user = createUser(d, newName);
        newId = user.id;
      });
      mutate((d) => joinByCode(d, code, newId));
      setJoined(true);
    } catch (e) {
      setError(e instanceof ActionError ? e.message : "Hata");
    }
  };

  if (!group) {
    return (
      <>
        <PageHeader title="Davet" back="/" />
        <main className="max-w-lg mx-auto px-4 py-10">
          <Card className="p-6 text-center">
            <p className="text-4xl mb-2">🤷</p>
            <p className="font-semibold">Davet bulunamadı</p>
            <p className="text-sm text-zinc-400 mt-1">
              Kod geçersiz olabilir. Davet bağlantısını kontrol et.
            </p>
          </Card>
        </main>
      </>
    );
  }

  if (joined || alreadyMember) {
    return (
      <>
        <PageHeader title="Davet" back="/" />
        <main className="max-w-lg mx-auto px-4 py-10">
          <Card className="p-6 text-center">
            <p className="text-4xl mb-2">🎉</p>
            <p className="font-semibold">
              {alreadyMember ? "Zaten bu grubun üyesisin" : "Gruba katıldın!"}
            </p>
            <a
              href={`/groups/${group.id}`}
              className="inline-flex h-11 items-center px-5 mt-4 rounded-xl bg-emerald-600 text-white font-medium"
            >
              {group.emoji} {group.name} grubuna git
            </a>
          </Card>
        </main>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Gruba Katıl" back="/" />
      <main className="max-w-lg mx-auto px-4 py-6 space-y-5">
        <Card className="p-6 text-center">
          <div
            className="w-16 h-16 mx-auto rounded-2xl flex items-center justify-center text-3xl"
            style={{ backgroundColor: `${group.color}22` }}
          >
            {group.emoji}
          </div>
          <h2 className="mt-3 text-xl font-bold">{group.name}</h2>
          <div className="mt-3 flex justify-center">
            <AvatarStack users={members} max={6} />
          </div>
          <p className="text-xs text-zinc-400 mt-2">{members.length} kişi bu grupta</p>
        </Card>

        <Button className="w-full" onClick={join}>
          Mevcut Profilimle Katıl ({db.users.find((u) => u.id === me)?.name})
        </Button>

        <div className="flex items-center gap-3 text-xs text-zinc-400">
          <span className="flex-1 h-px bg-zinc-200 dark:bg-zinc-800" />
          veya yeni profilyle
          <span className="flex-1 h-px bg-zinc-200 dark:bg-zinc-800" />
        </div>

        <Field label="Adın">
          <div className="flex gap-2">
            <input
              className={inputCls}
              placeholder="örn. Zeynep"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <Button variant="secondary" disabled={!newName.trim()} onClick={joinAsNew}>
              Katıl
            </Button>
          </div>
        </Field>

        {error && <p className="text-sm text-red-500 text-center">{error}</p>}
      </main>
    </>
  );
}
