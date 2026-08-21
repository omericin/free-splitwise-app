import { describe, expect, it } from "vitest";
import { emptyDB } from "../lib/db";
import {
  ActionError,
  addExpense,
  createGroup,
  createUser,
  deleteExpense,
  joinByCode,
  createInvite,
  leaveGroup,
  restoreExpense,
  updateExpense,
} from "../lib/actions";
import { computeGroupBalances } from "../lib/balance";

function setup() {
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
  return { db, a, b, g };
}

describe("grup ve üyelik", () => {
  it("son üye ayrılınca grup arşivlenir", () => {
    const { db, a, b, g } = setup();
    leaveGroup(db, g.id, b.id);
    leaveGroup(db, g.id, a.id);
    expect(db.groups.find((x) => x.id === g.id)?.deletedAt).toBeDefined();
  });

  it("bakiyesi olan üye gruptan ayrılamaz", () => {
    const { db, a, b, g } = setup();
    addExpense(db, {
      groupId: g.id,
      title: "X",
      amountCents: 1000,
      currency: "TRY",
      category: "other",
      date: "2026-08-01",
      splitMode: "equal",
      splitInputs: {},
      participantIds: [a.id, b.id],
      payers: [{ userId: a.id, paidCents: 1000 }],
      createdById: a.id,
    });
    expect(() => leaveGroup(db, g.id, b.id)).toThrow(ActionError);
  });

  it("davet kodu ile katılım çalışır", () => {
    const { db, a, g } = setup();
    const c = createUser(db, "Cem");
    const code = createInvite(db, g.id, a.id);
    joinByCode(db, code, c.id);
    expect(db.memberships.some((m) => m.groupId === g.id && m.userId === c.id)).toBe(true);
  });

  it("üye olmayan grup verisine masraf ekleyemez", () => {
    const { db, g } = setup();
    const outsider = createUser(db, "Dışarıdaki");
    expect(() =>
      addExpense(db, {
        groupId: g.id,
        title: "Hile",
        amountCents: 100,
        currency: "TRY",
        category: "other",
        date: "2026-08-01",
        splitMode: "equal",
        splitInputs: {},
        participantIds: [outsider.id],
        payers: [{ userId: outsider.id, paidCents: 100 }],
        createdById: outsider.id,
      }),
    ).toThrow(ActionError);
  });
});

describe("masraf yaşam döngüsü", () => {
  function addSample(db: ReturnType<typeof emptyDB>, a: string, b: string, g: string) {
    return addExpense(db, {
      groupId: g,
      title: "Yemek",
      amountCents: 6000,
      currency: "TRY",
      category: "food",
      date: "2026-08-01",
      splitMode: "equal",
      splitInputs: {},
      participantIds: [a, b],
      payers: [{ userId: a, paidCents: 6000 }],
      createdById: a,
    });
  }

  it("silinen masraf bakiyeyi sıfırlar, geri yükleme eski haline getirir", () => {
    const { db, a, b, g } = setup();
    const e = addSample(db, a.id, b.id, g.id);

    deleteExpense(db, e.id, a.id);
    let balances = computeGroupBalances(
      db.expenses.filter((x) => x.groupId === g.id),
      [],
    );
    expect(Object.values(balances.netByUser).every((v) => v === 0)).toBe(true);

    restoreExpense(db, e.id, a.id);
    balances = computeGroupBalances(
      db.expenses.filter((x) => x.groupId === g.id),
      [],
    );
    expect(balances.netByUser[b.id]).toBe(-3000);
    expect(balances.netByUser[a.id]).toBe(3000);
  });

  it("güncelleme revizyon kaydı oluşturur ve bakiyeyi günceller", () => {
    const { db, a, b, g } = setup();
    const e = addSample(db, a.id, b.id, g.id);
    updateExpense(db, e.id, {
      groupId: g.id,
      title: "Yemek (düzenlendi)",
      amountCents: 9000,
      currency: "TRY",
      category: "food",
      date: "2026-08-01",
      splitMode: "equal",
      splitInputs: {},
      participantIds: [a.id, b.id],
      payers: [{ userId: a.id, paidCents: 9000 }],
      editorId: a.id,
    });
    expect(db.revisions.filter((r) => r.expenseId === e.id)).toHaveLength(1);
    const balances = computeGroupBalances(
      db.expenses.filter((x) => x.groupId === g.id),
      [],
    );
    expect(balances.netByUser[b.id]).toBe(-4500);
  });

  it("çoklu ödeyici + eşit olmayan bölüştürme dengeli", () => {
    const { db, a, b, g } = setup();
    addExpense(db, {
      groupId: g.id,
      title: "Alışveriş",
      amountCents: 10000,
      currency: "TRY",
      category: "groceries",
      date: "2026-08-01",
      splitMode: "exact",
      splitInputs: { exact: { [a.id]: 7000, [b.id]: 3000 } },
      participantIds: [a.id, b.id],
      payers: [
        { userId: a.id, paidCents: 4000 },
        { userId: b.id, paidCents: 6000 },
      ],
      createdById: a.id,
    });
    const balances = computeGroupBalances(
      db.expenses.filter((x) => x.groupId === g.id),
      [],
    );
    expect(balances.netByUser[a.id]).toBe(-3000);
    expect(balances.netByUser[b.id]).toBe(3000);
    expect(
      Object.values(balances.netByUser).reduce((x, y) => x + y, 0),
    ).toBe(0);
  });
});
