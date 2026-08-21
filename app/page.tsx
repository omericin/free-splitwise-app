"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { ActionError, joinByCode } from "@/lib/actions";
import { computeGroupBalances } from "@/lib/balance";
import { AvatarStack } from "@/components/avatar";
import { BalanceText, Button, Card, EmptyState, Field, Modal, inputCls } from "@/components/ui";
import { PageHeader } from "@/components/nav";
import { formatCents } from "@/lib/money";

export default function GroupsPage() {
  const { db, mutate } = useStore();
  const router = useRouter();
  const me = db.currentUserId;
  const [showJoin, setShowJoin] = useState(false);
  const [code, setCode] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);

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

  const doJoin = () => {
    if (!me) return;
    setJoinError(null);
    let groupId = "";
    try {
      mutate((d) => {
        const g = joinByCode(d, code.trim(), me);
        groupId = g.id;
      });
      setShowJoin(false);
      setCode("");
      router.push(`/groups/${groupId}`);
    } catch (e) {
      setJoinError(e instanceof ActionError ? e.message : "Bir hata oluştu");
    }
  };

  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <span className="text-xl">💸</span> Free Splitwise
          </span>
        }
        right={
          <button
            onClick={() => {
              setJoinError(null);
              setShowJoin(true);
            }}
            className="text-sm font-medium text-emerald-600 dark:text-emerald-400 whitespace-nowrap"
          >
            🎟️ Kodla Katıl
          </button>
        }
      />
      <main className="max-w-lg mx-auto px-4 py-4 space-y-3">
        <Card className="p-4 flex items-center justify-between !bg-emerald-600 dark:!bg-emerald-700 !border-emerald-700/30 text-white">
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
            description="Kendi grubunu oluştur ya da davet kodu ile arkadaşının gruba katıl."
            action={
              <div className="flex gap-2">
                <Link
                  href="/groups/new"
                  className="inline-flex h-11 items-center px-5 rounded-xl bg-emerald-600 text-white font-medium"
                >
                  Grup Oluştur
                </Link>
                <Button variant="secondary" onClick={() => setShowJoin(true)}>
                  🎟️ Kodla Katıl
                </Button>
              </div>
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
        <>
          <button
            onClick={() => {
              setJoinError(null);
              setShowJoin(true);
            }}
            className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-4 z-40 w-14 h-14 rounded-full bg-surface border border-zinc-200 dark:border-zinc-700 text-emerald-600 dark:text-emerald-400 shadow-lg flex items-center justify-center active:scale-95 transition-transform"
            aria-label="Davet koduyla katıl"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6">
              <path d="M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v1a2 2 0 0 0 0 4v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1a2 2 0 0 0 0-4Z" />
              <path d="M13 7v2m0 6v2m0-6v.01" />
            </svg>
          </button>
          <Link
            href="/groups/new"
            className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-40 w-14 h-14 rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-600/30 flex items-center justify-center active:scale-95 transition-transform"
            aria-label="Yeni grup"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="w-6 h-6">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </Link>
        </>
      )}

      <Modal open={showJoin} onClose={() => setShowJoin(false)} title="Davet Koduyla Katıl">
        <div className="space-y-4">
          <Field label="8 haneli davet kodu" hint="Grup üyesinin seninle paylaştığı kodu gir.">
            <input
              className={`${inputCls} uppercase tracking-[0.25em] font-mono text-lg text-center`}
              placeholder="ABC12345"
              maxLength={8}
              autoComplete="off"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
              onKeyDown={(e) => e.key === "Enter" && code.trim().length === 8 && doJoin()}
            />
          </Field>
          {joinError && <p className="text-sm text-red-500">{joinError}</p>}
          <Button className="w-full" disabled={code.trim().length !== 8} onClick={doJoin}>
            Gruba Katıl
          </Button>
        </div>
      </Modal>
    </>
  );
}
