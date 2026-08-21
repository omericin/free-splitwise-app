"use client";

import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { ActionError, createSettlement } from "@/lib/actions";
import { formatCents, parseAmountToCents } from "@/lib/money";
import { todayISO } from "@/lib/date";
import { Avatar } from "./avatar";
import { Button, Field, Modal, inputCls } from "./ui";
import type { ID } from "@/lib/types";

const METHODS = [
  { id: "cash", label: "💵 Nakit" },
  { id: "bank_transfer", label: "🏦 Havale/EFT" },
  { id: "other", label: "📱 Diğer" },
] as const;

export function SettleModal({
  open,
  onClose,
  groupId,
  fromUserId,
  toUserId,
  maxCents,
}: {
  open: boolean;
  onClose: () => void;
  groupId: ID | null;
  fromUserId: ID;
  toUserId: ID;
  maxCents: number;
}) {
  const { db, mutate } = useStore();
  const me = db.currentUserId!;
  const [amount, setAmount] = useState((maxCents / 100).toFixed(2).replace(".", ","));
  const [method, setMethod] = useState<(typeof METHODS)[number]["id"]>("cash");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const fromUser = db.users.find((u) => u.id === fromUserId) ?? null;
  const toUser = db.users.find((u) => u.id === toUserId) ?? null;

  const cents = useMemo(() => parseAmountToCents(amount), [amount]);

  const submit = () => {
    setError(null);
    try {
      mutate((d) => {
        createSettlement(d, {
          groupId,
          fromUserId,
          toUserId,
          amountCents: cents,
          method,
          note,
          date: todayISO(),
          idempotencyKey: `st-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          createdById: me,
        });
      });
      onClose();
    } catch (e) {
      setError(e instanceof ActionError ? e.message : "Bir hata oluştu");
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Hesaplaş">
      <div className="flex items-center justify-center gap-3 mb-5">
        <div className="flex flex-col items-center gap-1">
          <Avatar user={fromUser} size="lg" />
          <span className="text-xs font-medium">{fromUser?.name}</span>
        </div>
        <div className="text-2xl">→</div>
        <div className="flex flex-col items-center gap-1">
          <Avatar user={toUser} size="lg" />
          <span className="text-xs font-medium">{toUser?.name}</span>
        </div>
      </div>

      <div className="space-y-4">
        <Field label={`Tutar (en fazla ${formatCents(maxCents)})`}>
          <div className="relative">
            <input
              className={`${inputCls} text-2xl font-bold pr-10`}
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-400 text-lg">₺</span>
          </div>
        </Field>

        <div>
          <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400 mb-2">Ödeme yöntemi</p>
          <div className="grid grid-cols-3 gap-2">
            {METHODS.map((m) => (
              <button
                key={m.id}
                onClick={() => setMethod(m.id)}
                className={`h-11 rounded-xl text-sm font-medium border transition-colors ${
                  method === m.id
                    ? "bg-emerald-600 border-emerald-600 text-white"
                    : "bg-surface border-zinc-200 dark:border-zinc-700"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-zinc-400">
            Ödeme manuel kaydedilir; uygulama üzerinden para transferi yapılmaz.
          </p>
        </div>

        <Field label="Not (opsiyonel)">
          <input
            className={inputCls}
            placeholder="örn. kapıdan nakit verdim"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>

        {error && <p className="text-sm text-red-500">{error}</p>}

        <Button className="w-full" disabled={!cents || cents <= 0} onClick={submit}>
          Ödemeyi Kaydet
        </Button>
      </div>
    </Modal>
  );
}
