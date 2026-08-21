"use client";

import Link from "next/link";
import { use, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import {
  ActionError,
  addComment,
  deleteComment,
  deleteExpense,
  restoreExpense,
} from "@/lib/actions";
import { categoryOf } from "@/lib/categories";
import { formatCents } from "@/lib/money";
import { formatDateTR, relativeTimeTR } from "@/lib/date";
import { Avatar } from "@/components/avatar";
import { Button, Card, EmptyState, inputCls } from "@/components/ui";
import { PageHeader } from "@/components/nav";

const FIELD_LABELS: Record<string, string> = {
  title: "Açıklama",
  amountCents: "Tutar",
  category: "Kategori",
  date: "Tarih",
  notes: "Not",
  splitMode: "Bölüştürme",
  payers: "Ödeyenler",
  shares: "Paylar",
};

function fmtValue(v: unknown): string {
  if (typeof v === "number") return v % 100 === 0 && v > 1000 ? `${(v / 100).toFixed(2)} ₺` : String(v);
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return `${v.length} kayıt`;
  if (v == null) return "—";
  return JSON.stringify(v);
}

export default function ExpenseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { db, mutate } = useStore();
  const me = db.currentUserId!;
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);

  const expense = db.expenses.find((e) => e.id === id);

  const data = useMemo(() => {
    if (!expense) return null;
    const comments = db.comments
      .filter((c) => c.expenseId === expense.id && !c.deletedAt)
      .sort((a, b) => a.createdAt - b.createdAt);
    const revisions = db.revisions
      .filter((r) => r.expenseId === expense.id)
      .sort((a, b) => b.at - a.at);
    const group = expense.groupId ? db.groups.find((g) => g.id === expense.groupId) : null;
    return { comments, revisions, group };
  }, [db, expense]);

  if (!expense || !data) {
    return (
      <>
        <PageHeader title="Masraf" back="/" />
        <EmptyState emoji="🫥" title="Masraf bulunamadı" />
      </>
    );
  }

  const cat = categoryOf(expense.category);
  const userName = (uid?: string) =>
    uid ? db.users.find((u) => u.id === uid)?.name ?? "Silinmiş üye" : "?";

  const postComment = () => {
    if (!comment.trim()) return;
    try {
      mutate((d) => addComment(d, expense.id, me, comment));
      setComment("");
    } catch (e) {
      setError(e instanceof ActionError ? e.message : "Hata");
    }
  };

  return (
    <>
      <PageHeader
        back={expense.groupId ? `/groups/${expense.groupId}` : "/"}
        title="Masraf Detayı"
        right={
          !expense.deletedAt ? (
            <Link
              href={`/expenses/${expense.id}/edit`}
              className="text-sm font-medium text-emerald-600 dark:text-emerald-400"
            >
              Düzenle
            </Link>
          ) : undefined
        }
      />

      <main className="max-w-lg mx-auto px-4 py-4 space-y-4">
        <Card className={`p-5 text-center ${expense.deletedAt ? "opacity-60" : ""}`}>
          <div className="w-14 h-14 mx-auto rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-2xl">
            {cat.emoji}
          </div>
          <h2 className="mt-2 text-lg font-semibold">{expense.title}</h2>
          <p className="text-3xl font-bold mt-1">{formatCents(expense.amountCents)}</p>
          <p className="text-xs text-zinc-400 mt-1">
            {cat.label} · {formatDateTR(expense.date)}
            {expense.recurrence && ` · 🔁 tekrarlı`}
          </p>
          {expense.notes && <p className="text-sm text-zinc-500 mt-2">{expense.notes}</p>}

          {expense.deletedAt ? (
            <Button
              variant="secondary"
              className="mt-4"
              onClick={() => mutate((d) => restoreExpense(d, expense.id, me))}
            >
              ↩︎ Geri Yükle
            </Button>
          ) : (
            <button
              onClick={() => {
                if (confirm("Bu masraf silinsin mi? Daha sonra geri yükleyebilirsin.")) {
                  mutate((d) => deleteExpense(d, expense.id, me));
                }
              }}
              className="mt-4 text-sm font-medium text-red-500"
            >
              Masrafı Sil
            </button>
          )}
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <Card className="p-4">
            <p className="text-xs font-semibold text-zinc-400 uppercase mb-2">Ödeyenler</p>
            {expense.payers.map((p) => (
              <div key={p.userId} className="flex items-center gap-2 py-1">
                <Avatar user={db.users.find((u) => u.id === p.userId) ?? null} size="sm" />
                <span className="flex-1 text-sm truncate">{userName(p.userId)}</span>
                <span className="text-sm font-semibold">{formatCents(p.paidCents)}</span>
              </div>
            ))}
          </Card>
          <Card className="p-4">
            <p className="text-xs font-semibold text-zinc-400 uppercase mb-2">Paylar</p>
            {expense.shares.map((s) => (
              <div key={s.userId} className="flex items-center gap-2 py-1">
                <Avatar user={db.users.find((u) => u.id === s.userId) ?? null} size="sm" />
                <span className="flex-1 text-sm truncate">{userName(s.userId)}</span>
                <span className="text-sm">{formatCents(s.shareCents)}</span>
              </div>
            ))}
          </Card>
        </div>

        <div>
          <p className="text-sm font-semibold text-zinc-500 dark:text-zinc-400 mb-2">
            Yorumlar ({data.comments.length})
          </p>
          <div className="space-y-2">
            {data.comments.map((c) => (
              <Card key={c.id} className="p-3 flex gap-3">
                <Avatar user={db.users.find((u) => u.id === c.authorId) ?? null} size="sm" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-zinc-400">
                    <span className="font-medium text-foreground">{userName(c.authorId)}</span>{" "}
                    · {relativeTimeTR(c.createdAt)}
                  </p>
                  <p className="text-sm mt-0.5 break-words">{c.text}</p>
                </div>
                {c.authorId === me && (
                  <button
                    onClick={() => mutate((d) => deleteComment(d, c.id, me))}
                    className="text-zinc-300 dark:text-zinc-600 hover:text-red-500 self-start"
                    aria-label="Yorumu sil"
                  >
                    ✕
                  </button>
                )}
              </Card>
            ))}
          </div>
          {!expense.deletedAt && (
            <div className="mt-2 flex gap-2">
              <input
                className={inputCls}
                placeholder="Yorum yaz…"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && postComment()}
              />
              <Button disabled={!comment.trim()} onClick={postComment}>
                Gönder
              </Button>
            </div>
          )}
        </div>

        {data.revisions.length > 0 && (
          <div>
            <p className="text-sm font-semibold text-zinc-500 dark:text-zinc-400 mb-2">
              Düzenleme Geçmişi
            </p>
            <div className="space-y-2">
              {data.revisions.map((r) => (
                <Card key={r.id} className="p-3">
                  <p className="text-xs text-zinc-400">
                    <span className="font-medium text-foreground">{userName(r.editorId)}</span>{" "}
                    düzenledi · {relativeTimeTR(r.at)}
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    {r.changes.map((ch, i) => (
                      <li key={i} className="text-xs">
                        <span className="font-medium">{FIELD_LABELS[ch.field] ?? ch.field}:</span>{" "}
                        <span className="text-red-400 line-through">{fmtValue(ch.oldValue)}</span>{" "}
                        → <span className="text-emerald-600 dark:text-emerald-400">{fmtValue(ch.newValue)}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              ))}
            </div>
          </div>
        )}

        {error && <p className="text-sm text-red-500 text-center">{error}</p>}
      </main>
    </>
  );
}
