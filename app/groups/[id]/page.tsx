"use client";

import Link from "next/link";
import { use, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import {
  ActionError,
  createInvite,
  leaveGroup,
  removeMember,
  toggleGroupSimplify,
} from "@/lib/actions";
import { computeGroupBalances } from "@/lib/balance";
import { categoryOf } from "@/lib/categories";
import { formatCents } from "@/lib/money";
import { monthKey, monthLabel, formatDateTR } from "@/lib/date";
import { Avatar, AvatarStack } from "@/components/avatar";
import { BalanceText, Button, Card, EmptyState, Segmented } from "@/components/ui";
import { PageHeader } from "@/components/nav";
import { SettleModal } from "@/components/settle-modal";

type Tab = "expenses" | "balances" | "members";

export default function GroupPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { db, mutate } = useStore();
  const me = db.currentUserId!;
  const [tab, setTab] = useState<Tab>("expenses");
  const [settlePair, setSettlePair] = useState<{ from: string; to: string; max: number } | null>(null);
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const group = db.groups.find((g) => g.id === id);

  const data = useMemo(() => {
    if (!group) return null;
    const expenses = db.expenses
      .filter((e) => e.groupId === group.id && !e.deletedAt)
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
    const balances = computeGroupBalances(
      db.expenses.filter((e) => e.groupId === group.id),
      db.settlements.filter((s) => s.groupId === group.id),
    );
    const members = db.memberships
      .filter((m) => m.groupId === group.id)
      .flatMap((m) => {
        const u = db.users.find((x) => x.id === m.userId);
        return u && !u.deletedAt ? [{ membership: m, user: u }] : [];
      });
    return { expenses, balances, members };
  }, [db, group]);

  if (!group || !data || group.deletedAt) {
    return (
      <>
        <PageHeader title="Grup" back="/" />
        <EmptyState emoji="🫥" title="Grup bulunamadı" />
      </>
    );
  }

  const myNet = data.balances.netByUser[me] ?? 0;
  const isMember = data.members.some((m) => m.user.id === me);
  const userName = (uid: string) =>
    db.users.find((u) => u.id === uid)?.name ?? "Silinmiş üye";

  const byMonth = new Map<string, typeof data.expenses>();
  for (const e of data.expenses) {
    const key = monthKey(e.date);
    if (!byMonth.has(key)) byMonth.set(key, []);
    byMonth.get(key)!.push(e);
  }

  const makeInvite = () => {
    let code = "";
    mutate((d) => {
      code = createInvite(d, group.id, me);
    });
    setInviteCode(code);
    setCopied(false);
  };

  const copyLink = async () => {
    if (!inviteCode) return;
    const url = `${window.location.origin}/join/${inviteCode}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {}
    setCopied(true);
  };

  const doLeave = () => {
    setError(null);
    try {
      mutate((d) => leaveGroup(d, group.id, me));
      router.push("/");
    } catch (e) {
      setError(e instanceof ActionError ? e.message : "Hata");
    }
  };

  return (
    <>
      <PageHeader
        back="/"
        title={
          <span className="flex items-center gap-2">
            <span>{group.emoji}</span>
            <span className="truncate">{group.name}</span>
          </span>
        }
      />

      <main className="max-w-lg mx-auto px-4 py-4 space-y-4">
        <Card className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-zinc-400">Senin bakiyen</p>
            <p
              className={`text-xl font-bold ${myNet > 0 ? "text-emerald-600 dark:text-emerald-400" : myNet < 0 ? "text-orange-500" : ""}`}
            >
              {formatCents(myNet)}
            </p>
          </div>
          <AvatarStack users={data.members.map((m) => m.user)} max={5} />
        </Card>

        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { id: "expenses", label: `Masraflar (${data.expenses.length})` },
            { id: "balances", label: "Bakiyeler" },
            { id: "members", label: `Üyeler (${data.members.length})` },
          ]}
        />

        {tab === "expenses" && (
          <div className="space-y-5">
            {data.expenses.length === 0 && (
              <EmptyState
                emoji="🧾"
                title="İlk masrafı ekle"
                description="Kim ne kadar ödedi, kimin payı neydi — gerisini biz hesaplarız."
              />
            )}
            {[...byMonth.entries()].map(([key, list]) => (
              <div key={key}>
                <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2 px-1">
                  {monthLabel(key)}
                </p>
                <Card className="divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
                  {list.map((e) => {
                    const myShare = e.shares.find((s) => s.userId === me)?.shareCents ?? 0;
                    const iPaid = e.payers.find((p) => p.userId === me)?.paidCents ?? 0;
                    const cat = categoryOf(e.category);
                    return (
                      <Link
                        key={e.id}
                        href={`/expenses/${e.id}`}
                        className="flex items-center gap-3 px-4 py-3 active:bg-zinc-50 dark:active:bg-zinc-800/60"
                      >
                        <span className="w-10 h-10 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-lg shrink-0">
                          {cat.emoji}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{e.title}</p>
                          <p className="text-xs text-zinc-400">
                            {userName(e.payers[0]?.userId)} ödedi · {formatDateTR(e.date)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold">{formatCents(e.amountCents)}</p>
                          <p className="text-[11px] text-zinc-400">
                            {iPaid > 0 && myShare !== iPaid
                              ? iPaid - myShare > 0
                                ? `sen +${((iPaid - myShare) / 100).toFixed(2)} ₺ aldın`
                                : `sen ${((myShare - iPaid) / 100).toFixed(2)} ₺`
                              : "sen dahil değilsin"}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </Card>
              </div>
            ))}
          </div>
        )}

        {tab === "balances" && (
          <div className="space-y-4">
            <Card className="p-4 flex items-center justify-between">
              <div>
                <p className="font-medium text-sm">Borçları basitleştir</p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Kim kime ne kadar borçlu yerine en az ödeme önerisi
                </p>
              </div>
              <button
                onClick={() => mutate((d) => toggleGroupSimplify(d, group.id, !group.simplifyDebts))}
                className={`w-12 h-7 rounded-full transition-colors relative ${
                  group.simplifyDebts ? "bg-emerald-600" : "bg-zinc-300 dark:bg-zinc-700"
                }`}
                aria-label="Basitleştirme modu"
              >
                <span
                  className={`absolute top-0.5 w-6 h-6 rounded-full bg-white shadow transition-all ${
                    group.simplifyDebts ? "left-[22px]" : "left-0.5"
                  }`}
                />
              </button>
            </Card>

            {(() => {
              const rows = group.simplifyDebts
                ? data.balances.simplified.map((t) => ({
                    key: `${t.fromUserId}-${t.toUserId}`,
                    from: t.fromUserId,
                    to: t.toUserId,
                    amount: t.amountCents,
                  }))
                : data.balances.pairs.map((p) => ({
                    key: `${p.fromUserId}-${p.toUserId}`,
                    from: p.fromUserId,
                    to: p.toUserId,
                    amount: p.amountCents,
                  }));
              if (rows.length === 0)
                return (
                  <EmptyState emoji="🎉" title="Herkes temiz!" description="Bu grupta açık borç yok." />
                );
              return (
                <Card className="divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
                  {rows.map((r) => (
                    <div key={r.key} className="flex items-center gap-3 px-4 py-3">
                      <Avatar user={db.users.find((u) => u.id === r.from) ?? null} size="sm" />
                      <div className="flex-1 min-w-0 text-sm">
                        <span className="font-medium">{userName(r.from)}</span>
                        <span className="text-zinc-400"> → </span>
                        <span className="font-medium">{userName(r.to)}</span>
                        <p className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          {formatCents(r.amount)}
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        className="!h-9 !px-3 text-sm"
                        onClick={() => setSettlePair({ from: r.from, to: r.to, max: r.amount })}
                      >
                        Hesaplaş
                      </Button>
                    </div>
                  ))}
                </Card>
              );
            })()}
          </div>
        )}

        {tab === "members" && (
          <div className="space-y-4">
            <Card className="divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
              {data.members.map((m) => {
                const net = data.balances.netByUser[m.user.id] ?? 0;
                return (
                  <div key={m.user.id} className="flex items-center gap-3 px-4 py-3">
                    <Avatar user={m.user} size="sm" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">
                        {m.user.name}
                        {m.user.id === me && " (sen)"}
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        {m.membership.role === "admin" ? "Yönetici" : "Üye"}
                      </p>
                    </div>
                    <BalanceText cents={net} />
                    {m.user.id !== me && net === 0 && (
                      <button
                        onClick={() => mutate((d) => removeMember(d, group.id, me, m.user.id))}
                        className="text-red-500 text-sm font-medium px-2"
                      >
                        Çıkar
                      </button>
                    )}
                  </div>
                );
              })}
            </Card>

            <Card className="p-4 space-y-3">
              <p className="font-medium text-sm">Gruba davet et</p>
              {!inviteCode ? (
                <Button variant="secondary" className="w-full" onClick={makeInvite}>
                  Davet Bağlantısı Oluştur
                </Button>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-zinc-400">
                    Bu bağlantıyı paylaş, arkadaşın gruba katılsın:
                  </p>
                  <code className="block text-xs bg-zinc-100 dark:bg-zinc-800 rounded-lg p-2.5 break-all select-all">
                    {typeof window !== "undefined" ? `${window.location.origin}/join/${inviteCode}` : ""}
                  </code>
                  <div className="flex gap-2">
                    <Button variant="secondary" className="flex-1" onClick={copyLink}>
                      {copied ? "✓ Kopyalandı" : "Bağlantıyı Kopyala"}
                    </Button>
                    <Button variant="ghost" onClick={() => setInviteCode(null)}>
                      Kapat
                    </Button>
                  </div>
                </div>
              )}
            </Card>

            {isMember && (
              <Button variant="danger" className="w-full" onClick={doLeave}>
                Gruptan Ayrıl
              </Button>
            )}
            {error && <p className="text-sm text-red-500 text-center">{error}</p>}
          </div>
        )}
      </main>

      {tab === "expenses" && isMember && (
        <Link
          href={`/groups/${group.id}/add`}
          className="fixed bottom-20 right-4 z-40 h-14 pl-4 pr-5 rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-600/30 flex items-center gap-2 font-medium active:scale-95 transition-transform"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="w-5 h-5">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Masraf
        </Link>
      )}

      {settlePair && (
        <SettleModal
          open
          onClose={() => setSettlePair(null)}
          groupId={group.id}
          fromUserId={settlePair.from}
          toUserId={settlePair.to}
          maxCents={settlePair.max}
        />
      )}
    </>
  );
}
