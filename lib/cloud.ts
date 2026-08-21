import type {
  Activity,
  Comment,
  DB,
  Expense,
  Group,
  ID,
  Invite,
  Membership,
  NotificationPrefs,
  Revision,
  Settlement,
  User,
} from "./types";
import { DEFAULT_NOTIFICATION_PREFS } from "./types";
import { DB_VERSION } from "./db";
import { uid } from "./id";

export const CLOUD_SCHEMA_VERSION = 1;
export const SESSION_KEY = "fs-session-v1";

const API_BASE = "https://api.jsonbin.io/v3/b";

export interface CloudUser extends User {
  salt?: string;
  passwordHash?: string;
  notificationPrefs?: NotificationPrefs;
  groupIds?: ID[];
}

export interface CloudDoc {
  schemaVersion: number;
  app: string;
  updatedAt: number | null;
  auth: { users: CloudUser[] };
  accounting: {
    groups: Group[];
    memberships: Membership[];
    invites: Invite[];
    expenses: Expense[];
    settlements: Settlement[];
    comments: Comment[];
    revisions: Revision[];
    activities: Activity[];
  };
}

export function emptyCloudDoc(): CloudDoc {
  return {
    schemaVersion: CLOUD_SCHEMA_VERSION,
    app: "free-splitwise",
    updatedAt: null,
    auth: { users: [] },
    accounting: {
      groups: [],
      memberships: [],
      invites: [],
      expenses: [],
      settlements: [],
      comments: [],
      revisions: [],
      activities: [],
    },
  };
}

export function toCloud(db: DB): CloudDoc {
  return {
    schemaVersion: CLOUD_SCHEMA_VERSION,
    app: "free-splitwise",
    updatedAt: Date.now(),
    auth: {
      users: db.users.map((u) => {
        const cloudUser = db.cloudUsers?.[u.id];
        return {
          ...u,
          ...(cloudUser ?? {}),
          notificationPrefs: db.notificationPrefs[u.id],
          groupIds: db.memberships
            .filter((m) => m.userId === u.id)
            .map((m) => m.groupId),
        } as CloudUser;
      }),
    },
    accounting: {
      groups: db.groups,
      memberships: db.memberships,
      invites: db.invites,
      expenses: db.expenses,
      settlements: db.settlements,
      comments: db.comments,
      revisions: db.revisions,
      activities: db.activities,
    },
  };
}

export function fromCloud(doc: CloudDoc, currentUserId: ID | null = null): DB {
  const users: User[] = [];
  const notificationPrefs: Record<ID, NotificationPrefs> = {};
  const cloudUsers: Record<ID, Pick<CloudUser, "salt" | "passwordHash">> = {};
  for (const cu of doc.auth.users ?? []) {
    const { salt, passwordHash, notificationPrefs: prefs, groupIds: _g, ...user } = cu;
    users.push(user);
    if (salt || passwordHash) cloudUsers[user.id] = { salt, passwordHash };
    notificationPrefs[user.id] = prefs ?? { ...DEFAULT_NOTIFICATION_PREFS };
  }
  return {
    version: DB_VERSION,
    users,
    groups: doc.accounting.groups ?? [],
    memberships: doc.accounting.memberships ?? [],
    invites: doc.accounting.invites ?? [],
    expenses: doc.accounting.expenses ?? [],
    settlements: doc.accounting.settlements ?? [],
    activities: doc.accounting.activities ?? [],
    comments: doc.accounting.comments ?? [],
    revisions: doc.accounting.revisions ?? [],
    notificationPrefs,
    cloudUsers,
    currentUserId,
  };
}

export function isCloudEnabled(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_JSONBIN_ACCESS_KEY &&
      process.env.NEXT_PUBLIC_JSONBIN_DB_BIN_ID,
  );
}

export class CloudError extends Error {}

export async function fetchCloudDoc(): Promise<CloudDoc> {
  const key = process.env.NEXT_PUBLIC_JSONBIN_ACCESS_KEY;
  const binId = process.env.NEXT_PUBLIC_JSONBIN_DB_BIN_ID;
  if (!key || !binId) throw new CloudError("Bulut yapılandırması eksik");
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/${binId}/latest?_=${Date.now()}`, {
      headers: { "X-Access-Key": key, "X-Bin-Meta": "false" },
      cache: "no-store",
    });
  } catch {
    throw new CloudError("Sunucuya ulaşılamadı");
  }
  if (!res.ok) throw new CloudError(`Bulut okuma hatası (${res.status})`);
  const doc = (await res.json()) as CloudDoc;
  if (!doc || doc.app !== "free-splitwise") throw new CloudError("Geçersiz bulut verisi");
  return doc;
}

export async function pushCloudDoc(doc: CloudDoc): Promise<void> {
  const key = process.env.NEXT_PUBLIC_JSONBIN_ACCESS_KEY;
  const binId = process.env.NEXT_PUBLIC_JSONBIN_DB_BIN_ID;
  if (!key || !binId) throw new CloudError("Bulut yapılandırması eksik");
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/${binId}`, {
      method: "PUT",
      headers: {
        "X-Access-Key": key,
        "Content-Type": "application/json",
        "X-Bin-Versioning": "false",
      },
      body: JSON.stringify(doc),
    });
  } catch {
    throw new CloudError("Sunucuya ulaşılamadı");
  }
  if (!res.ok) throw new CloudError(`Bulut yazma hatası (${res.status})`);
}

export function makeSalt(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export interface AuthInput {
  name?: string;
  email: string;
  password: string;
}

export async function signUpToDoc(
  doc: CloudDoc,
  input: AuthInput,
): Promise<{ doc: CloudDoc; user: User }> {
  const email = normalizeEmail(input.email);
  if (!input.name?.trim()) throw new CloudError("İsim gerekli");
  if (!email.includes("@")) throw new CloudError("Geçerli bir e-posta gir");
  if (input.password.length < 4) throw new CloudError("Şifre en az 4 karakter olmalı");
  if (doc.auth.users.some((u) => (u.email ?? "").toLocaleLowerCase("tr-TR") === email)) {
    throw new CloudError("Bu e-posta ile kayıtlı bir kullanıcı var");
  }
  const salt = makeSalt();
  const user: CloudUser = {
    id: uid(),
    name: input.name.trim(),
    email,
    color: "",
    createdAt: Date.now(),
    salt,
    passwordHash: await hashPassword(input.password, salt),
    notificationPrefs: { ...DEFAULT_NOTIFICATION_PREFS },
    groupIds: [],
  };
  const nextDoc = structuredClone(doc);
  nextDoc.auth.users.push(user);
  nextDoc.updatedAt = Date.now();
  const { salt: _s, passwordHash: _p, notificationPrefs: _n, groupIds: _g, ...plain } = user;
  return { doc: nextDoc, user: plain };
}

export async function signInFromDoc(
  doc: CloudDoc,
  input: AuthInput,
): Promise<User> {
  const email = normalizeEmail(input.email);
  const cloudUser = doc.auth.users.find(
    (u) => (u.email ?? "").toLocaleLowerCase("tr-TR") === email && !u.deletedAt,
  );
  if (!cloudUser || !cloudUser.salt || !cloudUser.passwordHash) {
    throw new CloudError("E-posta veya şifre hatalı");
  }
  const hash = await hashPassword(input.password, cloudUser.salt);
  if (hash !== cloudUser.passwordHash) {
    throw new CloudError("E-posta veya şifre hatalı");
  }
  const { salt: _s, passwordHash: _p, notificationPrefs: _n, groupIds: _g, ...plain } = cloudUser;
  return plain;
}

export interface Session {
  userId: ID;
  email: string;
}

export function loadSession(): Session | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Session;
    return parsed.userId ? parsed : null;
  } catch {
    return null;
  }
}

export function saveSession(session: Session): void {
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  window.localStorage.removeItem(SESSION_KEY);
}
