"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { ActionError, addExpense, updateExpense } from "@/lib/actions";
import { buildShares, SplitError } from "@/lib/split";
import { CATEGORIES } from "@/lib/categories";
import { formatCents, parseAmountToCents } from "@/lib/money";
import { todayISO } from "@/lib/date";
import { Avatar } from "./avatar";
import { Button, Card, Field, Segmented, inputCls } from "./ui";
import type { ID, RecurrenceFreq, SplitMode, Expense } from "@/lib/types";

type Mode = SplitMode;

const MODES: Array<{ id: Mode; label: string }> = [
  { id: "equal", label: "Eşit" },
  { id: "percentage", label: "Yüzde" },
  { id: "shares", label: "Pay" },
  { id: "exact", label: "Tam Tutar" },
];

const MODE_HINTS: Record<Mode, string> = {
  equal: "Tutar katılımcılara eşit bölünür.",
  percentage: "Her kişiye yüzde girilir; toplam %100 olmalı.",
  shares: 'Kişi başına "pay" ver — tutar paylarla orantılı bölünür. Örn. 2 pay + 1 pay = ⅔ ve ⅓.',
  exact: "Her kişinin kesin tutarını gir; toplam masrafa eşit olmalı.",
};

const RECURRENCE: Array<{ id: RecurrenceFreq | "none"; label: string }> = [
  { id: "none", label: "Tek seferlik" },
  { id: "weekly", label: "Haftalık" },
  { id: "biweekly", label: "2 Haftada bir" },
  { id: "monthly", label: "Aylık" },
  { id: "yearly", label: "Yıllık" },
];

export function ExpenseForm({
  groupId,
  participantIds,
  initial,
}: {
  groupId: ID | null;
  participantIds: ID[];
  initial?: Expense;
}) {
  const router = useRouter();
  const { db, mutate } = useStore();
  const me = db.currentUserId!;
  const currency = initial?.currency ?? (groupId
    ? db.groups.find((g) => g.id === groupId)?.currency ?? "TRY"
    : "TRY");

  const [amountStr, setAmountStr] = useState(
    initial ? (initial.amountCents / 100).toFixed(2).replace(".", ",") : "",
  );
  const [title, setTitle] = useState(initial?.title ?? "");
  const [category, setCategory] = useState(initial?.category ?? "other");
  const [date, setDate] = useState(initial?.date ?? todayISO());
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [participants, setParticipants] = useState<ID[]>(
    initial ? initial.shares.map((s) => s.userId) : participantIds,
  );
  const [payers, setPayers] = useState<Record<ID, string>>(() =>
    Object.fromEntries(
      (initial?.payers ?? []).map((p) => [(p.userId), (p.paidCents / 100).toFixed(2).replace(".", ",")]),
    ),
  );
  const [mode, setMode] = useState<Mode>(initial?.splitMode ?? "equal");
  const [percentages, setPercentages] = useState<Record<ID, string>>(() =>
    Object.fromEntries(
      Object.entries(initial?.splitInputs.percentages ?? {}).map(([k, v]) => [k, String(v)]),
    ),
  );
  const [shareCounts, setShareCounts] = useState<Record<ID, number>>(initial?.splitInputs.shares ?? {});
  const [exactAmounts, setExactAmounts] = useState<Record<ID, string>>(() =>
    Object.fromEntries(
      Object.entries(initial?.splitInputs.exact ?? {}).map(([k, v]) => [
        k,
        (v / 100).toFixed(2).replace(".", ","),
      ]),
    ),
  );
  const [recurrence, setRecurrence] = useState<RecurrenceFreq | "none">(
    initial?.recurrence?.freq ?? "none",
  );
  const [error, setError] = useState<string | null>(null);

  const amountCents = parseAmountToCents(amountStr);
  const userById = (id: ID) => db.users.find((u) => u.id === id);

  const payerTotal = useMemo(
    () =>
      Object.entries(payers).reduce(
        (acc, [, v]) => acc + (parseAmountToCents(v) || 0),
        0,
      ),
    [payers],
  );

  const preview = useMemo(() => {
    if (!amountCents || amountCents <= 0) return null;
    try {
      return buildShares(mode, amountCents, participants, {
        percentages: Object.fromEntries(
          Object.entries(percentages).map(([k, v]) => [k, Number(v.replace(",", ".")) || 0]),
        ),
        shares: shareCounts,
        exact: Object.fromEntries(
          Object.entries(exactAmounts).map(([k, v]) => [k, parseAmountToCents(v) || 0]),
        ),
      });
    } catch {
      return null;
    }
  }, [amountCents, mode, participants, percentages, shareCounts, exactAmounts]);

  const exactRemaining =
    mode === "exact"
      ? amountCents -
        participants.reduce((a, p) => a + (parseAmountToCents(exactAmounts[p] ?? "") || 0), 0)
      : 0;
  const pctSum = participants.reduce(
    (a, p) => a + (Number((percentages[p] ?? "").replace(",", ".")) || 0),
    0,
  );

  const toggleParticipant = (id: ID) => {
    setParticipants((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
    setPayers((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const submit = () => {
    setError(null);
    const splitInputs = {
      percentages: Object.fromEntries(
        Object.entries(percentages).map(([k, v]) => [k, Number(v.replace(",", ".")) || 0]),
      ),
      shares: shareCounts,
      exact: Object.fromEntries(
        Object.entries(exactAmounts).map(([k, v]) => [k, parseAmountToCents(v) || 0]),
      ),
    };
    const payersList = Object.entries(payers)
      .map(([userId, v]) => ({ userId, paidCents: parseAmountToCents(v) || 0 }))
      .filter((p) => p.paidCents > 0);
    try {
      if (initial) {
        mutate((d) =>
          updateExpense(d, initial.id, {
            groupId: initial.groupId,
            title,
            amountCents,
            currency: initial.currency,
            category,
            date,
            notes,
            splitMode: mode,
            splitInputs,
            participantIds: participants,
            payers: payersList,
            editorId: me,
          }),
        );
        router.push(`/expenses/${initial.id}`);
        return;
      }
      let newId = "";
      mutate((d) => {
        const expense = addExpense(d, {
          groupId,
          title,
          amountCents,
          currency,
          category,
          date,
          notes,
          splitMode: mode,
          splitInputs,
          participantIds: participants,
          payers: payersList,
          recurrence: recurrence === "none" ? undefined : recurrence,
          createdById: me,
        });
        newId = expense.id;
      });
      router.push(`/expenses/${newId}`);
    } catch (e) {
      setError(e instanceof ActionError || e instanceof SplitError ? e.message : "Bir hata oluştu");
    }
  };

  const valid =
    amountCents > 0 &&
    title.trim().length > 0 &&
    participants.length > 0 &&
    payerTotal === amountCents &&
    !!preview;

  return (
    <div className="space-y-5">
      <div className="text-center py-4">
        <input
          className="w-full bg-transparent text-center text-4xl font-bold outline-none placeholder:text-zinc-300 dark:placeholder:text-zinc-700"
          placeholder="0,00"
          inputMode="decimal"
          value={amountStr}
          onChange={(e) => setAmountStr(e.target.value)}
          aria-label="Tutar"
        />
        <p className="text-xs text-zinc-400 mt-1">Ne kadar ödendi?</p>
      </div>

      <Field label="Açıklama">
        <input
          className={inputCls}
          placeholder="örn. Akşam yemeği"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </Field>

      <div>
        <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400 mb-2">Kategori</p>
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => setCategory(c.id)}
              className={`shrink-0 h-10 px-3 rounded-xl text-sm font-medium border transition-colors ${
                category === c.id
                  ? "bg-emerald-600 border-emerald-600 text-white"
                  : "bg-surface border-zinc-200 dark:border-zinc-700"
              }`}
            >
              {c.emoji} {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Tarih">
          <input
            type="date"
            className={inputCls}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </Field>
        <Field label="Tekrar">
          <select
            className={inputCls}
            value={recurrence}
            onChange={(e) => setRecurrence(e.target.value as RecurrenceFreq | "none")}
          >
            {RECURRENCE.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="Not (opsiyonel)">
        <input
          className={inputCls}
          placeholder="örn. fatura bende"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </Field>

      <div>
        <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400 mb-2">
          Kim ödedi?{" "}
          <span className={`float-right ${payerTotal === amountCents && amountCents > 0 ? "text-emerald-500" : "text-orange-400"}`}>
            {formatCents(payerTotal)} / {formatCents(Math.max(amountCents, 0))}
          </span>
        </p>
        <Card className="divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
          {participantIds.map((pid) => (
            <div key={pid} className="flex items-center gap-3 px-4 py-2.5">
              <Avatar user={userById(pid) ?? null} size="sm" />
              <span className="flex-1 text-sm font-medium">
                {userById(pid)?.name}
                {pid === me && " (sen)"}
              </span>
              <div className="relative w-32">
                <input
                  className={`${inputCls} !h-10 text-right pr-8`}
                  inputMode="decimal"
                  placeholder="0,00"
                  value={payers[pid] ?? ""}
                  onChange={(e) =>
                    setPayers((prev) => {
                      const next = { ...prev };
                      if (e.target.value) next[pid] = e.target.value;
                      else delete next[pid];
                      return next;
                    })
                  }
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 text-sm">₺</span>
              </div>
            </div>
          ))}
        </Card>
      </div>

      <div>
        <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400 mb-2">
          Arasında nasıl bölüştürülsün?
        </p>
        <Segmented<Mode> value={mode} onChange={setMode} options={MODES} />
        <p className="mt-1.5 px-1 text-xs text-zinc-400">{MODE_HINTS[mode]}</p>

        <Card className="mt-2 divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
          {participants.length === 0 && (
            <p className="px-4 py-3 text-sm text-zinc-400">En az bir kişi seç.</p>
          )}
          {participants.map((pid) => (
            <div key={pid} className="flex items-center gap-3 px-4 py-2.5">
              <button onClick={() => toggleParticipant(pid)} className="shrink-0" aria-label="Çıkar">
                <Avatar user={userById(pid) ?? null} size="sm" />
              </button>
              <span className="flex-1 text-sm font-medium truncate">
                {userById(pid)?.name}
                {pid === me && " (sen)"}
              </span>

              {mode === "equal" && (
                <span className="text-sm text-zinc-400 tabular-nums">
                  {formatCents(preview?.find((s) => s.userId === pid)?.shareCents ?? 0)}
                </span>
              )}

              {mode === "percentage" && (
                <div className="relative w-24">
                  <input
                    className={`${inputCls} !h-10 text-right pr-7`}
                    inputMode="decimal"
                    placeholder="%"
                    value={percentages[pid] ?? ""}
                    onChange={(e) => setPercentages((p) => ({ ...p, [pid]: e.target.value }))}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 text-sm">%</span>
                </div>
              )}

              {mode === "shares" && (
                <div className="flex items-center gap-2">
                  <button
                    className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 font-bold"
                    onClick={() => setShareCounts((p) => ({ ...p, [pid]: Math.max(0, (p[pid] ?? 1) - 1) }))}
                  >
                    −
                  </button>
                  <span className="w-6 text-center font-semibold tabular-nums">{shareCounts[pid] ?? 1}</span>
                  <button
                    className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 font-bold"
                    onClick={() => setShareCounts((p) => ({ ...p, [pid]: (p[pid] ?? 1) + 1 }))}
                  >
                    +
                  </button>
                </div>
              )}

              {mode === "exact" && (
                <div className="relative w-28">
                  <input
                    className={`${inputCls} !h-10 text-right pr-8`}
                    inputMode="decimal"
                    placeholder="0,00"
                    value={exactAmounts[pid] ?? ""}
                    onChange={(e) => setExactAmounts((p) => ({ ...p, [pid]: e.target.value }))}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 text-sm">₺</span>
                </div>
              )}
            </div>
          ))}
        </Card>

        {mode === "percentage" && (
          <p className={`text-xs mt-1.5 ${Math.abs(pctSum - 100) < 0.005 ? "text-emerald-500" : "text-orange-400"}`}>
            Toplam: %{pctSum.toFixed(2)} {Math.abs(pctSum - 100) >= 0.005 && "(%100 olmalı)"}
          </p>
        )}
        {mode === "exact" && (
          <p className={`text-xs mt-1.5 ${exactRemaining === 0 ? "text-emerald-500" : "text-orange-400"}`}>
            Kalan: {formatCents(exactRemaining)} {exactRemaining !== 0 && "(tutarın tamamı dağıtılmalı)"}
          </p>
        )}
      </div>

      {error && <p className="text-sm text-red-500">{error}</p>}

      <Button className="w-full !h-13" disabled={!valid} onClick={submit}>
        {initial ? "Değişiklikleri Kaydet" : "Masrafı Kaydet"}
      </Button>
    </div>
  );
}
