import { describe, expect, it } from "vitest";
import { simplifyDebts } from "../lib/simplify";

function netSum(net: Record<string, number>): number {
  return Object.values(net).reduce((a, b) => a + b, 0);
}

describe("simplifyDebts", () => {
  it("3 kişilik basit döngüyü tek transfere indirger", () => {
    const transfers = simplifyDebts({ a: -100, b: -100, c: 200 });
    expect(transfers).toEqual([
      { fromUserId: "a", toUserId: "c", amountCents: 100 },
      { fromUserId: "b", toUserId: "c", amountCents: 100 },
    ]);
  });

  it("transfer sonrası net bakiyeler korunur", () => {
    const net: Record<string, number> = { a: -300, b: 100, c: 50, d: 150 };
    const before = netSum(net);
    const transfers = simplifyDebts(net);
    const after = { ...net };
    for (const t of transfers) {
      after[t.fromUserId] += t.amountCents;
      after[t.toUserId] -= t.amountCents;
    }
    expect(after).toEqual(Object.fromEntries(Object.keys(net).map((k) => [k, 0])));
    expect(before).toBe(0);
  });

  it("5+ kişilik karmaşık senaryo: transfer sayısı N-1'i geçmez", () => {
    const net: Record<string, number> = { a: -500, b: -250, c: -250, d: 400, e: 600 };
    const transfers = simplifyDebts(net);
    expect(transfers.length).toBeLessThanOrEqual(4);
    const settled: Record<string, number> = {};
    for (const t of transfers) {
      settled[t.fromUserId] = (settled[t.fromUserId] ?? 0) + t.amountCents;
      settled[t.toUserId] = (settled[t.toUserId] ?? 0) - t.amountCents;
    }
    for (const key of Object.keys(net)) {
      expect((net[key] ?? 0) + (settled[key] ?? 0)).toBe(0);
    }
  });

  it("en büyük alacaklı en büyük borçluyla eşleşir (greedy sırası)", () => {
    const transfers = simplifyDebts({ a: -1000, b: 400, c: 600 });
    expect(transfers[0]).toEqual({ fromUserId: "a", toUserId: "c", amountCents: 600 });
    expect(transfers[1]).toEqual({ fromUserId: "a", toUserId: "b", amountCents: 400 });
  });

  it("sıfır toplamlı özel durum: hepsi sıfırsa transfer yok", () => {
    expect(simplifyDebts({ a: 0, b: 0 })).toEqual([]);
  });

  it("zaten dengeli döngüde transfer üretmez", () => {
    expect(simplifyDebts({})).toEqual([]);
  });

  it("deterministiktir: aynı girdi aynı çıktı", () => {
    const net: Record<string, number> = { x: -700, y: -300, z: 450, w: 550 };
    const r1 = simplifyDebts(net);
    const r2 = simplifyDebts(net);
    expect(r1).toEqual(r2);
  });
});
