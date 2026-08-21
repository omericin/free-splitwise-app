"use client";

import { use } from "react";
import { useStore } from "@/lib/store";
import { ExpenseForm } from "@/components/expense-form";
import { EmptyState } from "@/components/ui";
import { PageHeader } from "@/components/nav";

export default function AddGroupExpensePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { db } = useStore();
  const group = db.groups.find((g) => g.id === id);
  const members = group
    ? db.memberships
        .filter((m) => m.groupId === group.id)
        .map((m) => m.userId)
    : [];

  if (!group || members.length === 0) {
    return (
      <>
        <PageHeader title="Masraf" back="/" />
        <EmptyState emoji="🫥" title="Grup bulunamadı" />
      </>
    );
  }

  return (
    <>
      <PageHeader
        back={`/groups/${group.id}`}
        title={
          <span className="flex items-center gap-2">
            <span>{group.emoji}</span> Masraf Ekle
          </span>
        }
      />
      <main className="max-w-lg mx-auto px-4 py-4">
        <ExpenseForm groupId={group.id} participantIds={members} />
      </main>
    </>
  );
}
