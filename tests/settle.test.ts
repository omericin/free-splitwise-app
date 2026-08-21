import { describe, expect, it } from "vitest";
import { emptyDB } from "../lib/db";
import {
  ActionError,
  addExpense,
  createSettlement,
  createUser,
  createGroup,
} from "../lib/actions";
import { computeGroupBalances, outstandingBetween } from "../lib/balance";

function setup() {
  const db = emptyDB();
  const a = createUser(db, "Ali");
  const b = createUser(db, "Ayşe");
  const g = createGroup(db, a.id, {
    name: "Test Grup",
    type: "trip",
    emoji: "✈️",
    color: "#059669",
    memberIds: [b.id],
  });
  return { db, a, b, g };
}

describe("createSettlement", () => {
  it("tam ödeme sonrası bakiye sıfırlanır", () => {
    const { db, a, b, g } = setup();
    addExpense(db, {
      groupId: g.id,
      title: "Yemek",
      amountCents: 10000,
      currency: "TRY",
      category: "food",
      date: "2026-08-01",
      splitMode: "equal",
      splitInputs: {},
      participantIds: [a.id, b.id],
      payers: [{ userId: a.id, paidCents: 10000 }],
      createdById: a.id,
    });
    const s = createSettlement(db, {
      groupId: g.id,
      fromUserId: b.id,
      toUserId: a.id,
      amountCents: 5000,
      method: "cash",
      idempotencyKey: "idem-1",
      createdById: b.id,
    });
    expect(s.amountCents).toBe(5000);
    const balances = computeGroupBalances(
      db.expenses.filter((e) => e.groupId === g.id),
      db.settlements.filter((x) => x.groupId === g.id),
    );
    expect(outstandingBetween(balances, b.id, a.id)).toBe(0);
  });

  it("kısmi ödeme bakiyeyi doğru azaltır", () => {
    const { db, a, b, g } = setup();
    addExpense(db, {
      groupId: g.id,
      title: "Otel",
      amountCents: 9000,
      currency: "TRY",
      category: "hotel",
      date: "2026-08-01",
      splitMode: "equal",
      splitInputs: {},
      participantIds: [a.id, b.id],
      payers: [{ userId: a.id, paidCents: 9000 }],
      createdById: a.id,
    });
    createSettlement(db, {
      groupId: g.id,
      fromUserId: b.id,
      toUserId: a.id,
      amountCents: 2000,
      method: "bank_transfer",
      idempotencyKey: "idem-2",
      createdById: b.id,
    });
    const balances = computeGroupBalances(
      db.expenses.filter((e) => e.groupId === g.id),
      db.settlements.filter((x) => x.groupId === g.id),
    );
    expect(outstandingBetween(balances, b.id, a.id)).toBe(2500);
  });

  it("idempotency: aynı anahtar iki kez işlenmez", () => {
    const { db, a, b, g } = setup();
    addExpense(db, {
      groupId: g.id,
      title: "Market",
      amountCents: 8000,
      currency: "TRY",
      category: "groceries",
      date: "2026-08-01",
      splitMode: "equal",
      splitInputs: {},
      participantIds: [a.id, b.id],
      payers: [{ userId: a.id, paidCents: 8000 }],
      createdById: a.id,
    });
    const first = createSettlement(db, {
      groupId: g.id,
      fromUserId: b.id,
      toUserId: a.id,
      amountCents: 3000,
      method: "cash",
      idempotencyKey: "same-key",
      createdById: b.id,
    });
    const second = createSettlement(db, {
      groupId: g.id,
      fromUserId: b.id,
      toUserId: a.id,
      amountCents: 3000,
      method: "cash",
      idempotencyKey: "same-key",
      createdById: b.id,
    });
    expect(second.id).toBe(first.id);
    expect(db.settlements.filter((s) => s.idempotencyKey === "same-key")).toHaveLength(1);
  });

  it("borçtan büyük ödeme reddedilir", () => {
    const { db, a, b, g } = setup();
    addExpense(db, {
      groupId: g.id,
      title: "Kahve",
      amountCents: 2000,
      currency: "TRY",
      category: "food",
      date: "2026-08-01",
      splitMode: "equal",
      splitInputs: {},
      participantIds: [a.id, b.id],
      payers: [{ userId: a.id, paidCents: 2000 }],
      createdById: a.id,
    });
    expect(() =>
      createSettlement(db, {
        groupId: g.id,
        fromUserId: b.id,
        toUserId: a.id,
        amountCents: 999999,
        method: "cash",
        idempotencyKey: "big",
        createdById: b.id,
      }),
    ).toThrow(ActionError);
  });

  it("borcu olmayan çift için ödeme reddedilir", () => {
    const { db, a, b, g } = setup();
    expect(() =>
      createSettlement(db, {
        groupId: g.id,
        fromUserId: a.id,
        toUserId: b.id,
        amountCents: 100,
        method: "cash",
        idempotencyKey: "none",
        createdById: a.id,
      }),
    ).toThrow(ActionError);
  });
});
