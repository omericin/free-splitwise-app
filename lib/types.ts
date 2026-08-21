export type ID = string;

export interface User {
  id: ID;
  name: string;
  email?: string;
  color: string;
  emoji?: string;
  createdAt: number;
  deletedAt?: number;
}

export type GroupType = "home" | "trip" | "event" | "couple" | "other";

export interface Group {
  id: ID;
  name: string;
  type: GroupType;
  emoji: string;
  color: string;
  currency: string;
  simplifyDebts: boolean;
  createdById: ID;
  createdAt: number;
  deletedAt?: number;
}

export type MemberRole = "admin" | "member";

export interface Membership {
  id: ID;
  groupId: ID;
  userId: ID;
  role: MemberRole;
  joinedAt: number;
}

export interface Invite {
  id: ID;
  groupId: ID;
  code: string;
  createdById: ID;
  createdAt: number;
  usedById?: ID;
  usedAt?: number;
}

export type SplitMode = "equal" | "percentage" | "shares" | "exact";
export type RecurrenceFreq = "weekly" | "biweekly" | "monthly" | "yearly";

export interface ExpensePayer {
  userId: ID;
  paidCents: number;
}

export interface ExpenseShare {
  userId: ID;
  shareCents: number;
}

export interface RecurrenceRule {
  freq: RecurrenceFreq;
  nextDate: string;
}

export interface Expense {
  id: ID;
  groupId: ID | null;
  title: string;
  amountCents: number;
  currency: string;
  category: string;
  date: string;
  notes?: string;
  splitMode: SplitMode;
  splitInputs: SplitInputs;
  payers: ExpensePayer[];
  shares: ExpenseShare[];
  recurrence?: RecurrenceRule;
  createdById: ID;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export interface SplitInputs {
  percentages?: Record<ID, number>;
  shares?: Record<ID, number>;
  exact?: Record<ID, number>;
}

export type PaymentMethod = "cash" | "bank_transfer" | "other";

export interface Settlement {
  id: ID;
  groupId: ID | null;
  fromUserId: ID;
  toUserId: ID;
  amountCents: number;
  method: PaymentMethod;
  note?: string;
  date: string;
  idempotencyKey: string;
  createdById: ID;
  createdAt: number;
  deletedAt?: number;
}

export type ActivityAction =
  | "group_created"
  | "member_joined"
  | "member_left"
  | "invite_created"
  | "expense_created"
  | "expense_updated"
  | "expense_deleted"
  | "expense_restored"
  | "settlement_created"
  | "settlement_deleted"
  | "comment_added";

export type ActivityTargetType =
  | "group"
  | "membership"
  | "invite"
  | "expense"
  | "settlement"
  | "comment";

export interface Activity {
  id: ID;
  groupId: ID | null;
  actorId: ID;
  action: ActivityAction;
  targetType: ActivityTargetType;
  targetId: ID;
  summary: string;
  amountCents?: number;
  timestamp: number;
}

export interface Comment {
  id: ID;
  expenseId: ID;
  authorId: ID;
  text: string;
  createdAt: number;
  deletedAt?: number;
}

export interface FieldChange {
  field: string;
  oldValue: unknown;
  newValue: unknown;
}

export interface Revision {
  id: ID;
  expenseId: ID;
  editorId: ID;
  at: number;
  changes: FieldChange[];
  snapshot: Expense;
}

export type NotificationEventType =
  | "expense_added"
  | "expense_updated"
  | "expense_deleted"
  | "settlement"
  | "invite"
  | "comment";

export type NotificationPrefs = Record<NotificationEventType, boolean>;

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  expense_added: true,
  expense_updated: true,
  expense_deleted: true,
  settlement: true,
  invite: true,
  comment: true,
};

export interface DB {
  version: number;
  users: User[];
  groups: Group[];
  memberships: Membership[];
  invites: Invite[];
  expenses: Expense[];
  settlements: Settlement[];
  activities: Activity[];
  comments: Comment[];
  revisions: Revision[];
  notificationPrefs: Record<ID, NotificationPrefs>;
  cloudUsers?: Record<ID, { salt?: string; passwordHash?: string }>;
  currentUserId: ID | null;
}
