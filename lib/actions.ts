import type {
  Activity,
  ActivityAction,
  Comment,
  DB,
  Expense,
  FieldChange,
  Group,
  ID,
  NotificationEventType,
  RecurrenceFreq,
  Revision,
  Settlement,
  SplitInputs,
  SplitMode,
  User,
} from "./types";
import { DEFAULT_NOTIFICATION_PREFS } from "./types";
import { uid, inviteCode } from "./id";
import { buildShares, SplitError } from "./split";
import { addPeriod, todayISO } from "./date";
import { outstandingBetween, computeGroupBalances } from "./balance";

export class ActionError extends Error {}

function pushActivity(
  db: DB,
  actorId: ID,
  action: ActivityAction,
  targetType: Activity["targetType"],
  targetId: ID,
  summary: string,
  groupId: ID | null,
  amountCents?: number,
) {
  const activity: Activity = {
    id: uid(),
    groupId,
    actorId,
    action,
    targetType,
    targetId,
    summary,
    timestamp: Date.now(),
  };
  if (amountCents !== undefined) activity.amountCents = amountCents;
  db.activities.push(activity);
}

export function eventTypeForAction(action: ActivityAction): NotificationEventType | null {
  switch (action) {
    case "expense_created":
      return "expense_added";
    case "expense_updated":
      return "expense_updated";
    case "expense_deleted":
    case "expense_restored":
      return "expense_deleted";
    case "settlement_created":
      return "settlement";
    case "invite_created":
      return "invite";
    case "comment_added":
      return "comment";
    default:
      return null;
  }
}

export function createUser(db: DB, name: string, email?: string): User {
  const trimmed = name.trim();
  if (!trimmed) throw new ActionError("İsim gerekli");
  const user: User = {
    id: uid(),
    name: trimmed,
    email: email?.trim() || undefined,
    color: "",
    createdAt: Date.now(),
  };
  db.users.push(user);
  db.notificationPrefs[user.id] = { ...DEFAULT_NOTIFICATION_PREFS };
  if (!db.currentUserId) db.currentUserId = user.id;
  return user;
}

export function setCurrentUser(db: DB, userId: ID) {
  if (!db.users.some((u) => u.id === userId)) throw new ActionError("Kullanıcı bulunamadı");
  db.currentUserId = userId;
}

export function createGroup(
  db: DB,
  creatorId: ID,
  input: { name: string; type: Group["type"]; emoji: string; color: string; currency?: string; memberIds?: ID[] },
): Group {
  if (!input.name.trim()) throw new ActionError("Grup adı gerekli");
  const group: Group = {
    id: uid(),
    name: input.name.trim(),
    type: input.type,
    emoji: input.emoji,
    color: input.color,
    currency: input.currency ?? "TRY",
    simplifyDebts: true,
    createdById: creatorId,
    createdAt: Date.now(),
  };
  db.groups.push(group);
  const memberIds = new Set([creatorId, ...(input.memberIds ?? [])]);
  for (const userId of memberIds) {
    db.memberships.push({
      id: uid(),
      groupId: group.id,
      userId,
      role: userId === creatorId ? "admin" : "member",
      joinedAt: Date.now(),
    });
  }
  pushActivity(db, creatorId, "group_created", "group", group.id, `grubu oluşturdu`, group.id);
  return group;
}

export function getGroupMembers(db: DB, groupId: ID): User[] {
  return db.memberships
    .filter((m) => m.groupId === groupId)
    .map((m) => db.users.find((u) => u.id === m.userId))
    .filter((u): u is User => !!u && !u.deletedAt);
}

export function isMember(db: DB, groupId: ID, userId: ID): boolean {
  return db.memberships.some((m) => m.groupId === groupId && m.userId === userId);
}

export function assertMember(db: DB, groupId: ID, userId: ID) {
  if (!isMember(db, groupId, userId)) {
    throw new ActionError("Bu grubun üyesi değilsin");
  }
}

export function createInvite(db: DB, groupId: ID, creatorId: ID): string {
  assertMember(db, groupId, creatorId);
  const code = inviteCode();
  db.invites.push({
    id: uid(),
    groupId,
    code,
    createdById: creatorId,
    createdAt: Date.now(),
  });
  pushActivity(db, creatorId, "invite_created", "invite", code, "gruba davet bağlantısı oluşturdu", groupId);
  return code;
}

export function resolveInvite(db: DB, code: string): Group | null {
  const invite = db.invites.find((i) => i.code === code.toUpperCase());
  if (!invite) return null;
  return db.groups.find((g) => g.id === invite.groupId && !g.deletedAt) ?? null;
}

export function joinByCode(db: DB, code: string, userId: ID): Group {
  const invite = db.invites.find((i) => i.code === code.toUpperCase());
  if (!invite) throw new ActionError("Davet kodu geçersiz");
  const group = db.groups.find((g) => g.id === invite.groupId);
  if (!group || group.deletedAt) throw new ActionError("Grup bulunamadı");
  if (isMember(db, group.id, userId)) throw new ActionError("Zaten bu grubun üyesisin");

  if (group.deletedAt) delete group.deletedAt;
  db.memberships.push({
    id: uid(),
    groupId: group.id,
    userId,
    role: "member",
    joinedAt: Date.now(),
  });
  invite.usedById = userId;
  invite.usedAt = Date.now();

  const user = db.users.find((u) => u.id === userId);
  pushActivity(
    db,
    userId,
    "member_joined",
    "membership",
    group.id,
    `${user?.name ?? "Biri"} gruba katıldı`,
    group.id,
  );
  return group;
}

export function addMemberDirectly(db: DB, groupId: ID, actorId: ID, name: string, email?: string): User {
  assertMember(db, groupId, actorId);
  const existing = db.users.find(
    (u) => !u.deletedAt && u.name.toLocaleLowerCase("tr-TR") === name.trim().toLocaleLowerCase("tr-TR"),
  );
  const user = existing ?? createUser(db, name, email);
  if (isMember(db, groupId, user.id)) throw new ActionError("Kullanıcı zaten üye");
  db.memberships.push({
    id: uid(),
    groupId,
    userId: user.id,
    role: "member",
    joinedAt: Date.now(),
  });
  pushActivity(db, user.id, "member_joined", "membership", groupId, `${user.name} eklendi`, groupId);
  return user;
}

function archiveIfEmpty(db: DB, groupId: ID) {
  const remaining = db.memberships.filter((m) => m.groupId === groupId);
  if (remaining.length === 0) {
    const group = db.groups.find((g) => g.id === groupId);
    if (group && !group.deletedAt) group.deletedAt = Date.now();
  }
}

export function leaveGroup(db: DB, groupId: ID, userId: ID) {
  assertMember(db, groupId, userId);
  const balances = computeGroupBalances(
    db.expenses.filter((e) => e.groupId === groupId),
    db.settlements.filter((s) => s.groupId === groupId),
  );
  const net = balances.netByUser[userId] ?? 0;
  if (net !== 0) {
    throw new ActionError(
      "Gruptan ayrılmadan önce bakiyen sıfır olmalı. Önce hesaplaş.",
    );
  }
  db.memberships = db.memberships.filter(
    (m) => !(m.groupId === groupId && m.userId === userId),
  );
  const user = db.users.find((u) => u.id === userId);
  pushActivity(db, userId, "member_left", "membership", groupId, `${user?.name ?? "Biri"} gruptan ayrıldı`, groupId);
  archiveIfEmpty(db, groupId);
}

export function removeMember(db: DB, groupId: ID, actorId: ID, memberId: ID) {
  assertMember(db, groupId, actorId);
  if (!isMember(db, groupId, memberId)) throw new ActionError("Kullanıcı üye değil");
  const balances = computeGroupBalances(
    db.expenses.filter((e) => e.groupId === groupId),
    db.settlements.filter((s) => s.groupId === groupId),
  );
  const net = balances.netByUser[memberId] ?? 0;
  if (net !== 0) {
    throw new ActionError("Bu kullanıcının grubda bakiyesi var. Önce hesaplaşılmalı.");
  }
  db.memberships = db.memberships.filter(
    (m) => !(m.groupId === groupId && m.userId === memberId),
  );
  const user = db.users.find((u) => u.id === memberId);
  pushActivity(db, actorId, "member_left", "membership", groupId, `${user?.name ?? "Üye"} gruptan çıkarıldı`, groupId);
  archiveIfEmpty(db, groupId);
}

export function markUserDeleted(db: DB, userId: ID) {
  const user = db.users.find((u) => u.id === userId);
  if (!user) throw new ActionError("Kullanıcı bulunamadı");
  user.deletedAt = Date.now();
  for (const group of db.groups) {
    if (!group.deletedAt && isMember(db, group.id, userId)) {
      try {
        leaveGroup(db, group.id, userId);
      } catch {
        db.memberships = db.memberships.filter(
          (m) => !(m.groupId === group.id && m.userId === userId),
        );
        archiveIfEmpty(db, group.id);
      }
    }
  }
  if (db.currentUserId === userId) {
    const next = db.users.find((u) => !u.deletedAt && u.id !== userId);
    db.currentUserId = next?.id ?? null;
  }
}

export interface AddExpenseInput {
  groupId: ID | null;
  title: string;
  amountCents: number;
  currency: string;
  category: string;
  date: string;
  notes?: string;
  splitMode: SplitMode;
  splitInputs: SplitInputs;
  participantIds: ID[];
  payers: Array<{ userId: ID; paidCents: number }>;
  recurrence?: RecurrenceFreq;
  createdById: ID;
}

export function addExpense(db: DB, input: AddExpenseInput): Expense {
  if (input.groupId) assertMember(db, input.groupId, input.createdById);

  let shares;
  try {
    shares = buildShares(input.splitMode, input.amountCents, input.participantIds, input.splitInputs);
  } catch (e) {
    if (e instanceof SplitError) throw new ActionError(e.message);
    throw e;
  }

  const totalPaid = input.payers.reduce((a, p) => a + p.paidCents, 0);
  if (totalPaid !== input.amountCents) {
    throw new ActionError("Ödeyenlerin toplamı masraf tutarına eşit olmalı");
  }

  const now = Date.now();
  const expense: Expense = {
    id: uid(),
    groupId: input.groupId,
    title: input.title.trim() || "Adsız masraf",
    amountCents: input.amountCents,
    currency: input.currency,
    category: input.category,
    date: input.date,
    notes: input.notes?.trim() || undefined,
    splitMode: input.splitMode,
    splitInputs: input.splitInputs,
    payers: input.payers.filter((p) => p.paidCents > 0),
    shares,
    recurrence: input.recurrence
      ? { freq: input.recurrence, nextDate: addPeriod(input.date, input.recurrence) }
      : undefined,
    createdById: input.createdById,
    createdAt: now,
    updatedAt: now,
  };
  db.expenses.push(expense);

  const payerNames = expense.payers
    .map((p) => db.users.find((u) => u.id === p.userId)?.name)
    .filter(Boolean)
    .join(", ");
  pushActivity(
    db,
    input.createdById,
    "expense_created",
    "expense",
    expense.id,
    `"${expense.title}" masrafını ekledi (${payerNames} ödedi)`,
    expense.groupId,
    expense.amountCents,
  );
  return expense;
}

function diffExpenses(before: Expense, after: Expense): FieldChange[] {
  const changes: FieldChange[] = [];
  const fields: Array<keyof Expense> = [
    "title",
    "amountCents",
    "category",
    "date",
    "notes",
    "splitMode",
  ];
  for (const field of fields) {
    const oldValue = before[field];
    const newValue = after[field];
    if (JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
      changes.push({ field, oldValue, newValue });
    }
  }
  if (JSON.stringify(before.payers) !== JSON.stringify(after.payers)) {
    changes.push({ field: "payers", oldValue: before.payers, newValue: after.payers });
  }
  if (JSON.stringify(before.shares) !== JSON.stringify(after.shares)) {
    changes.push({ field: "shares", oldValue: before.shares, newValue: after.shares });
  }
  return changes;
}

export interface UpdateExpenseInput extends Omit<AddExpenseInput, "createdById"> {
  editorId: ID;
}

export function updateExpense(db: DB, expenseId: ID, input: UpdateExpenseInput): Expense {
  const before = db.expenses.find((e) => e.id === expenseId && !e.deletedAt);
  if (!before) throw new ActionError("Masraf bulunamadı");
  if (before.groupId) assertMember(db, before.groupId, input.editorId);

  let shares;
  try {
    shares = buildShares(input.splitMode, input.amountCents, input.participantIds, input.splitInputs);
  } catch (e) {
    if (e instanceof SplitError) throw new ActionError(e.message);
    throw e;
  }

  const totalPaid = input.payers.reduce((a, p) => a + p.paidCents, 0);
  if (totalPaid !== input.amountCents) {
    throw new ActionError("Ödeyenlerin toplamı masraf tutarına eşit olmalı");
  }

  const after: Expense = {
    ...before,
    title: input.title.trim() || before.title,
    amountCents: input.amountCents,
    category: input.category,
    date: input.date,
    notes: input.notes?.trim() || undefined,
    splitMode: input.splitMode,
    splitInputs: input.splitInputs,
    payers: input.payers.filter((p) => p.paidCents > 0),
    shares,
    updatedAt: Date.now(),
  };

  const changes = diffExpenses(before, after);
  if (changes.length === 0) return before;

  Object.assign(before, after);

  const revision: Revision = {
    id: uid(),
    expenseId: before.id,
    editorId: input.editorId,
    at: Date.now(),
    changes,
    snapshot: structuredClone(before),
  };
  db.revisions.push(revision);

  pushActivity(
    db,
    input.editorId,
    "expense_updated",
    "expense",
    before.id,
    `"${before.title}" masrafını düzenledi`,
    before.groupId,
    before.amountCents,
  );
  return before;
}

export function deleteExpense(db: DB, expenseId: ID, actorId: ID) {
  const expense = db.expenses.find((e) => e.id === expenseId && !e.deletedAt);
  if (!expense) throw new ActionError("Masraf bulunamadı");
  if (expense.groupId) assertMember(db, expense.groupId, actorId);
  expense.deletedAt = Date.now();
  pushActivity(
    db,
    actorId,
    "expense_deleted",
    "expense",
    expense.id,
    `"${expense.title}" masrafını sildi`,
    expense.groupId,
    expense.amountCents,
  );
}

export function restoreExpense(db: DB, expenseId: ID, actorId: ID) {
  const expense = db.expenses.find((e) => e.id === expenseId && e.deletedAt);
  if (!expense) throw new ActionError("Silinmiş masraf bulunamadı");
  if (expense.groupId) assertMember(db, expense.groupId, actorId);
  delete expense.deletedAt;
  expense.updatedAt = Date.now();
  pushActivity(
    db,
    actorId,
    "expense_restored",
    "expense",
    expense.id,
    `"${expense.title}" masrafını geri yükledi`,
    expense.groupId,
    expense.amountCents,
  );
}

export function materializeRecurring(db: DB): number {
  const today = todayISO();
  let count = 0;
  for (const template of db.expenses) {
    if (template.deletedAt || !template.recurrence) continue;
    while (template.recurrence.nextDate <= today) {
      const occurrenceDate = template.recurrence.nextDate;
      const clone: Expense = {
        ...structuredClone(template),
        id: uid(),
        date: occurrenceDate,
        recurrence: undefined,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      clone.recurrence = undefined;
      db.expenses.push(clone);
      pushActivity(
        db,
        template.createdById,
        "expense_created",
        "expense",
        clone.id,
        `"${clone.title}" (tekrarlayan) masrafı oluşturuldu`,
        clone.groupId,
        clone.amountCents,
      );
      template.recurrence.nextDate = addPeriod(occurrenceDate, template.recurrence.freq);
      count++;
    }
  }
  return count;
}

export interface CreateSettlementInput {
  groupId: ID | null;
  fromUserId: ID;
  toUserId: ID;
  amountCents: number;
  method: Settlement["method"];
  note?: string;
  date?: string;
  idempotencyKey: string;
  createdById: ID;
}

export function createSettlement(db: DB, input: CreateSettlementInput): Settlement {
  if (input.idempotencyKey && db.settlements.some((s) => s.idempotencyKey === input.idempotencyKey)) {
    const existing = db.settlements.find((s) => s.idempotencyKey === input.idempotencyKey)!;
    return existing;
  }
  if (input.fromUserId === input.toUserId) {
    throw new ActionError("Kendine ödeme yapamazsın");
  }
  if (input.amountCents <= 0) {
    throw new ActionError("Tutar sıfırdan büyük olmalı");
  }

  let expenses: Expense[] = [];
  let settlements: Settlement[] = [];
  if (input.groupId) {
    assertMember(db, input.groupId, input.createdById);
    expenses = db.expenses.filter((e) => e.groupId === input.groupId);
    settlements = db.settlements.filter((s) => s.groupId === input.groupId);
  } else {
    expenses = db.expenses.filter((e) => e.groupId === null);
    settlements = db.settlements.filter((s) => s.groupId === null);
  }

  const balances = computeGroupBalances(expenses, settlements);
  const outstanding = outstandingBetween(balances, input.fromUserId, input.toUserId);
  if (outstanding <= 0) {
    throw new ActionError("Bu kişiye olan borcun bulunmuyor");
  }
  if (input.amountCents > outstanding) {
    throw new ActionError(`Tutar borçtan büyük olamaz (kalan borç: ${(outstanding / 100).toFixed(2)} TL)`);
  }

  const settlement: Settlement = {
    id: uid(),
    groupId: input.groupId,
    fromUserId: input.fromUserId,
    toUserId: input.toUserId,
    amountCents: input.amountCents,
    method: input.method,
    note: input.note?.trim() || undefined,
    date: input.date ?? todayISO(),
    idempotencyKey: input.idempotencyKey || uid(),
    createdById: input.createdById,
    createdAt: Date.now(),
  };
  db.settlements.push(settlement);

  const fromUser = db.users.find((u) => u.id === input.fromUserId);
  const toUser = db.users.find((u) => u.id === input.toUserId);
  pushActivity(
    db,
    input.createdById,
    "settlement_created",
    "settlement",
    settlement.id,
    `${fromUser?.name} → ${toUser?.name} ödemesi kaydedildi`,
    settlement.groupId,
    settlement.amountCents,
  );
  return settlement;
}

export function deleteSettlement(db: DB, settlementId: ID, actorId: ID) {
  const settlement = db.settlements.find((s) => s.id === settlementId && !s.deletedAt);
  if (!settlement) throw new ActionError("Ödeme bulunamadı");
  settlement.deletedAt = Date.now();
  pushActivity(
    db,
    actorId,
    "settlement_deleted",
    "settlement",
    settlement.id,
    "ödeme kaydı silindi",
    settlement.groupId,
    settlement.amountCents,
  );
}

export function addComment(db: DB, expenseId: ID, authorId: ID, text: string): Comment {
  const expense = db.expenses.find((e) => e.id === expenseId);
  if (!expense) throw new ActionError("Masraf bulunamadı");
  if (!text.trim()) throw new ActionError("Yorum boş olamaz");
  const comment: Comment = {
    id: uid(),
    expenseId,
    authorId,
    text: text.trim(),
    createdAt: Date.now(),
  };
  db.comments.push(comment);
  pushActivity(
    db,
    authorId,
    "comment_added",
    "comment",
    comment.id,
    `"${expense.title}" masrafına yorum yaptı`,
    expense.groupId,
  );
  return comment;
}

export function deleteComment(db: DB, commentId: ID, actorId: ID) {
  const comment = db.comments.find((c) => c.id === commentId && !c.deletedAt);
  if (!comment) throw new ActionError("Yorum bulunamadı");
  if (comment.authorId !== actorId) throw new ActionError("Sadece kendi yorumunu silebilirsin");
  comment.deletedAt = Date.now();
}

export function setNotificationPref(db: DB, userId: ID, event: NotificationEventType, enabled: boolean) {
  if (!db.notificationPrefs[userId]) {
    db.notificationPrefs[userId] = { ...DEFAULT_NOTIFICATION_PREFS };
  }
  db.notificationPrefs[userId][event] = enabled;
}

export function toggleGroupSimplify(db: DB, groupId: ID, enabled: boolean) {
  const group = db.groups.find((g) => g.id === groupId);
  if (!group) throw new ActionError("Grup bulunamadı");
  group.simplifyDebts = enabled;
}

export function updateGroup(
  db: DB,
  groupId: ID,
  patch: Partial<Pick<Group, "name" | "emoji" | "color" | "type" | "currency">>,
) {
  const group = db.groups.find((g) => g.id === groupId);
  if (!group) throw new ActionError("Grup bulunamadı");
  Object.assign(group, patch);
}

export function deleteGroup(db: DB, groupId: ID, actorId: ID) {
  const group = db.groups.find((g) => g.id === groupId && !g.deletedAt);
  if (!group) throw new ActionError("Grup bulunamadı");
  assertMember(db, groupId, actorId);
  const balances = computeGroupBalances(
    db.expenses.filter((e) => e.groupId === groupId),
    db.settlements.filter((s) => s.groupId === groupId),
  );
  const hasDebt = Object.values(balances.netByUser).some((v) => v !== 0);
  if (hasDebt) throw new ActionError("Grubun açık bakiyeleri varken silinemez");
  group.deletedAt = Date.now();
}
