import { describe, expect, it } from "vitest";
import { emptyDB } from "../lib/db";
import { createGroup, createUser, addExpense } from "../lib/actions";
import {
  emptyCloudDoc,
  fromCloud,
  signInFromDoc,
  signUpToDoc,
  toCloud,
  CloudError,
} from "../lib/cloud";

describe("cloud eşleme", () => {
  it("toCloud/fromCloud gidiş-dönüşü tüm veriyi korur", async () => {
    const db = emptyDB();
    const a = createUser(db, "Ali");
    const b = createUser(db, "Ayşe");
    const g = createGroup(db, a.id, {
      name: "Grup",
      type: "home",
      emoji: "🏠",
      color: "#059669",
      memberIds: [b.id],
    });
    addExpense(db, {
      groupId: g.id,
      title: "Yemek",
      amountCents: 5000,
      currency: "TRY",
      category: "food",
      date: "2026-08-01",
      splitMode: "equal",
      splitInputs: {},
      participantIds: [a.id, b.id],
      payers: [{ userId: a.id, paidCents: 5000 }],
      createdById: a.id,
    });

    const doc = toCloud(db);
    expect(doc.auth.users).toHaveLength(2);
    expect(doc.accounting.groups).toHaveLength(1);
    expect(doc.accounting.expenses).toHaveLength(1);
    expect(doc.auth.users[0].groupIds).toContain(g.id);

    const restored = fromCloud(doc, a.id);
    expect(restored.users).toEqual(db.users);
    expect(restored.groups).toEqual(db.groups);
    expect(restored.memberships).toEqual(db.memberships);
    expect(restored.expenses).toEqual(db.expenses);
    expect(restored.notificationPrefs[a.id]).toBeDefined();
    expect(restored.currentUserId).toBe(a.id);
  });

  it("kimlik bilgileri bulut turunda kaybolmaz", async () => {
    let doc = emptyCloudDoc();
    const { doc: nextDoc } = await signUpToDoc(doc, {
      name: "Ali",
      email: "ali@ornek.com",
      password: "1234",
    });
    doc = nextDoc;
    expect(doc.auth.users[0].salt).toBeDefined();
    expect(doc.auth.users[0].passwordHash).toBeDefined();

    const restored = fromCloud(doc, doc.auth.users[0].id);
    expect(restored.cloudUsers?.[doc.auth.users[0].id]?.passwordHash).toBeDefined();

    const repushed = toCloud(restored);
    expect(repushed.auth.users[0].passwordHash).toBe(doc.auth.users[0].passwordHash);
  });

  it("fromCloud eksik alanlarla toleranslıdır", () => {
    const doc = emptyCloudDoc();
    const db = fromCloud(doc);
    expect(db.users).toEqual([]);
    expect(db.expenses).toEqual([]);
    expect(db.currentUserId).toBeNull();
  });
});

describe("auth", () => {
  it("kayıt sonra giriş başarılı çalışır", async () => {
    let doc = emptyCloudDoc();
    const { doc: nextDoc, user } = await signUpToDoc(doc, {
      name: "Ayşe",
      email: "Ayse@Ornek.com",
      password: "1234",
    });
    doc = nextDoc;
    expect(user.email).toBe("ayse@ornek.com");

    const signedIn = await signInFromDoc(doc, {
      email: "ayse@ornek.com",
      password: "1234",
    });
    expect(signedIn.id).toBe(user.id);
  });

  it("yanlış şifre reddedilir", async () => {
    let doc = emptyCloudDoc();
    const { doc: nextDoc } = await signUpToDoc(doc, {
      name: "Ali",
      email: "ali@ornek.com",
      password: "1234",
    });
    doc = nextDoc;
    await expect(
      signInFromDoc(doc, { email: "ali@ornek.com", password: "9999" }),
    ).rejects.toThrow(CloudError);
  });

  it("aynı e-posta ile ikinci kayıt engellenir", async () => {
    let doc = emptyCloudDoc();
    const { doc: nextDoc } = await signUpToDoc(doc, {
      name: "Ali",
      email: "ali@ornek.com",
      password: "1234",
    });
    doc = nextDoc;
    await expect(
      signUpToDoc(doc, { name: "Ali 2", email: "ALI@ORNEK.com", password: "5678" }),
    ).rejects.toThrow(CloudError);
  });

  it("kısa şifre ve geçersiz e-posta reddedilir", async () => {
    await expect(
      signUpToDoc(emptyCloudDoc(), { name: "X", email: "gecersiz", password: "1234" }),
    ).rejects.toThrow(CloudError);
    await expect(
      signUpToDoc(emptyCloudDoc(), { name: "X", email: "a@b.com", password: "12" }),
    ).rejects.toThrow(CloudError);
  });
});
