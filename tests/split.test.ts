import { describe, expect, it } from "vitest";
import {
  buildShares,
  computeEqual,
  computeExact,
  computePercentage,
  computeShares,
  distributeLargestRemainder,
  SplitError,
} from "../lib/split";

describe("distributeLargestRemainder", () => {
  it("toplam her zaman orijinal tutara eşit", () => {
    for (let total = 1; total <= 500; total++) {
      const parts = distributeLargestRemainder(total, [3, 5, 7, 11]);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
    }
  });

  it("bölünemeyen tutarda kalan kuruşlar en büyük kesirli paya gider", () => {
    const parts = distributeLargestRemainder(100, [1, 1, 1]);
    expect(parts).toEqual([34, 33, 33]);
  });
});

describe("computeEqual", () => {
  it("100 TL'yi 3 kişiye böler (kuruş kaybı yok)", () => {
    const shares = computeEqual(10000, ["a", "b", "c"]);
    expect(shares.map((s) => s.shareCents).sort((x, y) => y - x)).toEqual([3334, 3333, 3333]);
    expect(shares.reduce((a, s) => a + s.shareCents, 0)).toBe(10000);
  });

  it("tek kişi tümünü alır", () => {
    expect(computeEqual(9999, ["a"])).toEqual([{ userId: "a", shareCents: 9999 }]);
  });
});

describe("computePercentage", () => {
  it("yüzdelere göre böler ve toplamı korur", () => {
    const shares = computePercentage(1000, { a: 33.33, b: 33.33, c: 33.34 });
    expect(shares.reduce((a, s) => a + s.shareCents, 0)).toBe(1000);
  });

  it("toplamı 100 olmayan yüzde hata verir", () => {
    expect(() => computePercentage(1000, { a: 50, b: 40 })).toThrow(SplitError);
  });
});

describe("computeShares", () => {
  it("pay oranlarına göre böler (2:1)", () => {
    const shares = computeShares(10000, { a: 2, b: 1 });
    expect(shares.find((s) => s.userId === "a")!.shareCents).toBe(6667);
    expect(shares.find((s) => s.userId === "b")!.shareCents).toBe(3333);
  });

  it("sıfır paylı kullanıcı listede yer almaz", () => {
    const shares = computeShares(10000, { a: 1, b: 0 });
    expect(shares.some((s) => s.userId === "b")).toBe(false);
  });
});

describe("computeExact", () => {
  it("tam tutarlar toplamı tutara eşitse kabul eder", () => {
    expect(computeExact(10000, { a: 6000, b: 4000 })).toHaveLength(2);
  });

  it("toplam tutarla uyuşmazsa hata verir", () => {
    expect(() => computeExact(10000, { a: 6000, b: 3999 })).toThrow(SplitError);
  });
});

describe("buildShares", () => {
  const participants = ["a", "b", "c"];

  it("dört modda da toplam tutarı garanti eder", () => {
    const cases: Array<[SplitModeCase]> = [];
    void cases;
    const equal = buildShares("equal", 12345, participants, {});
    const pct = buildShares("percentage", 12345, participants, {
      percentages: { a: 40, b: 35, c: 25 },
    });
    const sh = buildShares("shares", 12345, participants, { shares: { a: 3, b: 2, c: 1 } });
    const exact = buildShares("exact", 12345, participants, {
      exact: { a: 10000, b: 2000, c: 345 },
    });
    for (const result of [equal, pct, sh, exact]) {
      expect(result.reduce((a, s) => a + s.shareCents, 0)).toBe(12345);
    }
  });

  it("negatif tutar hata verir", () => {
    expect(() => buildShares("equal", -5, participants, {})).toThrow(SplitError);
  });

  it("katılımcı yoksa hata verir", () => {
    expect(() => buildShares("equal", 100, [], {})).toThrow(SplitError);
  });
});

type SplitModeCase = "equal";
