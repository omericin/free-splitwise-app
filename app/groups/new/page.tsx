"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { createGroup } from "@/lib/actions";
import { GROUP_COLORS, GROUP_EMOJIS, GROUP_TYPES } from "@/lib/categories";
import { Avatar } from "@/components/avatar";
import { Button, Card, Field, inputCls } from "@/components/ui";
import { PageHeader } from "@/components/nav";

export default function NewGroupPage() {
  const router = useRouter();
  const { db, mutate } = useStore();
  const me = db.currentUserId!;
  const [name, setName] = useState("");
  const [type, setType] = useState<(typeof GROUP_TYPES)[number]["id"]>("home");
  const [emoji, setEmoji] = useState("🏠");
  const [color, setColor] = useState(GROUP_COLORS[0]);
  const [selected, setSelected] = useState<string[]>([]);
  const [newName, setNewName] = useState("");

  const knownUsers = db.users.filter((u) => !u.deletedAt && u.id !== me);

  const toggle = (id: string) =>
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  const addNewMember = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const lower = trimmed.toLocaleLowerCase("tr-TR");
    let userId = db.users.find(
      (u) => !u.deletedAt && u.name.toLocaleLowerCase("tr-TR") === lower,
    )?.id;
    if (!userId) {
      const newId = `u-${Date.now()}`;
      mutate((d) => {
        d.users.push({ id: newId, name: trimmed, color: "", createdAt: Date.now() });
      });
      userId = newId;
    }
    setSelected((p) => (p.includes(userId!) ? p : [...p, userId!]));
    setNewName("");
  };

  const submit = () => {
    if (!name.trim()) return;
    let groupId = "";
    mutate((d) => {
      const g = createGroup(d, me, {
        name,
        type,
        emoji,
        color,
        memberIds: selected,
      });
      groupId = g.id;
    });
    router.push(`/groups/${groupId}`);
  };

  return (
    <>
      <PageHeader title="Yeni Grup" back="/" />
      <main className="max-w-lg mx-auto px-4 py-4 space-y-5">
        <Field label="Grup adı">
          <input
            className={inputCls}
            placeholder="örn. Bodrum Tatili"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>

        <div>
          <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400 mb-2">Grup türü</p>
          <div className="flex flex-wrap gap-2">
            {GROUP_TYPES.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setType(t.id);
                  setEmoji(t.emoji);
                }}
                className={`h-10 px-3.5 rounded-xl text-sm font-medium border transition-colors ${
                  type === t.id
                    ? "bg-emerald-600 border-emerald-600 text-white"
                    : "bg-surface border-zinc-200 dark:border-zinc-700"
                }`}
              >
                {t.emoji} {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400 mb-2">Simge</p>
            <div className="flex flex-wrap gap-1.5">
              {GROUP_EMOJIS.map((e) => (
                <button
                  key={e}
                  onClick={() => setEmoji(e)}
                  className={`w-9 h-9 rounded-lg text-lg ${
                    emoji === e ? "bg-emerald-100 dark:bg-emerald-900 ring-2 ring-emerald-500" : ""
                  }`}
                >
                  {e}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400 mb-2">Renk</p>
            <div className="flex flex-wrap gap-2">
              {GROUP_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => setColor(c)}
                  className={`w-8 h-8 rounded-full ${color === c ? "ring-2 ring-offset-2 ring-zinc-400 dark:ring-offset-zinc-900" : ""}`}
                  style={{ backgroundColor: c }}
                  aria-label={c}
                />
              ))}
            </div>
          </div>
        </div>

        <div>
          <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400 mb-2">Üyeler</p>
          <Card className="divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
            {knownUsers.length === 0 && (
              <p className="px-4 py-3 text-sm text-zinc-400">
                Kayıtlı kullanıcı yok — aşağıdan ekleyebilir veya davet kodu ile katılmalarını sağlayabilirsin.
              </p>
            )}
            {knownUsers.map((f) => (
              <button
                key={f.id}
                onClick={() => toggle(f.id)}
                className="w-full flex items-center gap-3 px-4 py-3 active:bg-zinc-50 dark:active:bg-zinc-800/60"
              >
                <Avatar user={f} size="sm" />
                <span className="flex-1 text-left text-sm font-medium">{f.name}</span>
                <span
                  className={`w-6 h-6 rounded-full border-2 flex items-center justify-center text-xs ${
                    selected.includes(f.id)
                      ? "bg-emerald-600 border-emerald-600 text-white"
                      : "border-zinc-300 dark:border-zinc-600"
                  }`}
                >
                  {selected.includes(f.id) ? "✓" : ""}
                </span>
              </button>
            ))}
          </Card>
          <div className="mt-2 flex gap-2">
            <input
              className={inputCls}
              placeholder="Yeni kişi adı"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addNewMember()}
            />
            <Button variant="secondary" onClick={addNewMember}>
              Ekle
            </Button>
          </div>
        </div>

        <Button className="w-full" disabled={!name.trim()} onClick={submit}>
          Grubu Oluştur
        </Button>
      </main>
    </>
  );
}
