"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useStore } from "@/lib/store";
import { computeGroupBalances } from "@/lib/balance";
import { AvatarStack } from "@/components/avatar";
import { BalanceText, Card, EmptyState } from "@/components/ui";
import { PageHeader } from "@/components/nav";
import { formatCents } from "@/lib/money";

export default function GroupsPage() {
  const { db } = useStore();
  const me = db.currentUserId;

  const groups = useMemo(() => {
    if (!me) return [];
    return db.groups
      .filter((g) => !g.deletedAt)
      .filter((g) => db.memberships.some((m) => m.groupId === g.id && m.userId === me))
      .map((g) => {
        const balances = computeGroupBalances(
          db.expenses.filter((e) => e.groupId === g.id),
          db.settlements.filter((s) => s.groupId === g.id),
        );
        const members = db.memberships
          .filter((m) => m.groupId === g.id)
          .map((m) => db.users.find((u) => u.id === m.userId))
          .filter((u): u is NonNullable<typeof u> => !!u && !u.deletedAt);
        return {
          group: g,
          net: balances.netByUser[me] ?? 0,
          members,
        };
      });
  }, [db, me]);

  const total = groups.reduce((a, x) => a + x.net, 0);

  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <span className="text-xl">💸</span> Free Splitwise
          </span>
        }
      />
      <main className="max-w-lg mx-auto px-4 py-4 space-y-3">
        <Card className="p-4 flex items-center justify-between bg-emerald-600 dark:bg-emerald-700 !border-emerald-700/30 text-white">
          <div>
            <p className="text-xs text-emerald-100">Toplam bakiyen</p>
            <p className="text-2xl font-bold mt-0.5">{formatCents(total)}</p>
            <p className="text-[11px] text-emerald-100 mt-0.5">
              {total > 0 ? "sana toplamda bu kadar borçlu" : total < 0 ? "sen toplamda bu kadar borçlusun" : "her şey temiz"}
            </p>
          </div>
          <div className="text-4xl opacity-80">{total === 0 ? "✌️" : "🧾"}</div>
        </Card>

        {groups.length === 0 ? (
          <EmptyState
            emoji="👥"
            title="Henüz grup yok"
            description="Ev arkadaşları, seyahat ya da düğün masrafları için bir grup oluştur."
            action={
              <Link
                href="/groups/new"
                className="inline-flex h-11 items-center px-5 rounded-xl bg-emerald-600 text-white font-medium"
              >
                Grup Oluştur
              </Link>
            }
          />
        ) : (
          groups.map(({ group, net, members }) => (
            <Link key={group.id} href={`/groups/${group.id}`} className="block">
              <Card className="p-4 flex items-center gap-3">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shrink-0"
                  style={{ backgroundColor: `${group.color}22` }}
                >
                  {group.emoji}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold truncate">{group.name}</p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <AvatarStack users={members} max={4} />
                    <span className="text-xs text-zinc-400">{members.length} kişi</span>
                  </div>
                </div>
                <BalanceText cents={net} />
              </Card>
            </Link>
          ))
        )}
      </main>
      {groups.length > 0 && (
        <Link
          href="/groups/new"
          className="fixed bottom-20 right-4 z-40 w-14 h-14 rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-600/30 flex items-center justify-center active:scale-95 transition-transform"
          aria-label="Yeni grup"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="w-6 h-6">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </Link>
      )}
    </>
  );
}
