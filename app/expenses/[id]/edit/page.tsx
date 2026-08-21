"use client";

import { use } from "react";
import { useStore } from "@/lib/store";
import { ExpenseForm } from "@/components/expense-form";
import { EmptyState } from "@/components/ui";
import { PageHeader } from "@/components/nav";

export default function EditExpensePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { db } = useStore();
  const expense = db.expenses.find((e) => e.id === id && !e.deletedAt);

  if (!expense) {
    return (
      <>
        <PageHeader title="Düzenle" back="/" />
        <EmptyState emoji="🫥" title="Masraf bulunamadı" />
      </>
    );
  }

  const members = expense.groupId
    ? db.memberships.filter((m) => m.groupId === expense.groupId).map((m) => m.userId)
    : [db.currentUserId!, ...expense.shares.map((s) => s.userId)].filter(
        (v, i, arr) => arr.indexOf(v) === i,
      );

  return (
    <>
      <PageHeader
        back={`/expenses/${expense.id}`}
        title="Masrafı Düzenle"
      />
      <main className="max-w-lg mx-auto px-4 py-4">
        <ExpenseForm
          groupId={expense.groupId}
          participantIds={members}
          initial={expense}
        />
        <p className="mt-3 text-center text-[11px] text-zinc-400">
          Değişiklikler geçmişe kaydedilir; eski hali kaybolmaz.
        </p>
      </main>
    </>
  );
}
