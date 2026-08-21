"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { relativeTimeTR } from "@/lib/date";
import { formatCents } from "@/lib/money";
import { Avatar } from "@/components/avatar";
import { Card, EmptyState, Segmented } from "@/components/ui";
import { PageHeader } from "@/components/nav";
import type { ActivityAction } from "@/lib/types";

const ACTION_META: Record<ActivityAction, { emoji: string; text: string }> = {
  group_created: { emoji: "👥", text: "" },
  member_joined: { emoji: "👋", text: "" },
  member_left: { emoji: "🚪", text: "" },
  invite_created: { emoji: "🔗", text: "" },
  expense_created: { emoji: "🧾", text: "" },
  expense_updated: { emoji: "✏️", text: "" },
  expense_deleted: { emoji: "🗑️", text: "" },
  expense_restored: { emoji: "♻️", text: "" },
  settlement_created: { emoji: "🤝", text: "" },
  settlement_deleted: { emoji: "↩️", text: "" },
  comment_added: { emoji: "💬", text: "" },
};

type Filter = "all" | "expenses" | "settlements";

export default function ActivityPage() {
  const { db } = useStore();
  const me = db.currentUserId!;
  const [filter, setFilter] = useState<Filter>("all");

  const myGroupIds = useMemo(
    () =>
      new Set(db.memberships.filter((m) => m.userId === me).map((m) => m.groupId)),
    [db.memberships, me],
  );

  const activities = useMemo(() => {
    return db.activities
      .filter((a) => a.groupId === null || myGroupIds.has(a.groupId))
      .filter((a) => {
        if (filter === "expenses")
          return a.action.startsWith("expense") || a.action === "comment_added";
        if (filter === "settlements")
          return a.action.startsWith("settlement");
        return true;
      })
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 100);
  }, [db.activities, myGroupIds, filter]);

  return (
    <>
      <PageHeader title="Hareketler" />
      <main className="max-w-lg mx-auto px-4 py-4 space-y-4">
        <Segmented<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { id: "all", label: "Tümü" },
            { id: "expenses", label: "Masraflar" },
            { id: "settlements", label: "Ödemeler" },
          ]}
        />

        {activities.length === 0 ? (
          <EmptyState
            emoji="📭"
            title="Henüz hareket yok"
            description="Masraf eklediğinde, ödeme kaydettiğinde ve grup olaylarında burada görünecek."
          />
        ) : (
          <div className="space-y-2">
            {activities.map((a) => {
              const meta = ACTION_META[a.action];
              const actor = db.users.find((u) => u.id === a.actorId);
              const group = a.groupId ? db.groups.find((g) => g.id === a.groupId) : null;
              return (
                <Card key={a.id} className="p-3.5 flex gap-3 items-start">
                  <Avatar user={actor ?? null} size="sm" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm leading-snug">
                      <span className="font-semibold">{actor?.name ?? "Bilinmeyen"}</span>{" "}
                      {meta.emoji} {a.summary}
                    </p>
                    <p className="text-[11px] text-zinc-400 mt-1 flex items-center gap-1.5">
                      {relativeTimeTR(a.timestamp)}
                      {group && (
                        <>
                          {" · "}
                          <Link href={`/groups/${group.id}`} className="underline underline-offset-2">
                            {group.emoji} {group.name}
                          </Link>
                        </>
                      )}
                    </p>
                  </div>
                  {a.amountCents !== undefined && (
                    <span className="text-sm font-semibold shrink-0">
                      {formatCents(a.amountCents)}
                    </span>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </main>
    </>
  );
}
