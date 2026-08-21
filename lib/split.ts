import type { ExpenseShare, ID, SplitInputs, SplitMode } from "./types";

export class SplitError extends Error {}

export function distributeLargestRemainder(
  totalCents: number,
  weights: number[],
): number[] {
  const n = weights.length;
  if (n === 0) {
    if (totalCents !== 0) throw new SplitError("Katılımcı yok ama tutar sıfırdan farklı");
    return [];
  }
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  if (totalWeight <= 0) throw new SplitError("Geçersiz ağırlıklar");

  const exact = weights.map((w) => (totalCents * w) / totalWeight);
  const floors = exact.map((v) => Math.floor(v));
  let remainder = totalCents - floors.reduce((a, b) => a + b, 0);

  const order = exact
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);

  const result = floors;
  for (const { i } of order) {
    if (remainder <= 0) break;
    result[i] += 1;
    remainder -= 1;
  }
  return result;
}

export function computeEqual(totalCents: number, userIds: ID[]): ExpenseShare[] {
  const parts = distributeLargestRemainder(
    totalCents,
    userIds.map(() => 1),
  );
  return zipShares(userIds, parts);
}

export function computePercentage(
  totalCents: number,
  percentages: Record<ID, number>,
): ExpenseShare[] {
  const entries = Object.entries(percentages);
  const sum = entries.reduce((acc, [, p]) => acc + p, 0);
  if (Math.abs(sum - 100) > 1e-6) {
    throw new SplitError(`Yüzdelerin toplamı %100 olmalı (şu an %${sum.toFixed(2)})`);
  }
  if (entries.some(([, p]) => p < 0)) {
    throw new SplitError("Yüzdeler negatif olamaz");
  }
  const ids = entries.map(([id]) => id);
  const parts = distributeLargestRemainder(
    totalCents,
    entries.map(([, p]) => p),
  );
  return zipShares(ids, parts);
}

export function computeShares(
  totalCents: number,
  shares: Record<ID, number>,
): ExpenseShare[] {
  const entries = Object.entries(shares).filter(([, s]) => s > 0);
  if (entries.length === 0) throw new SplitError("En az bir pay girilmeli");
  const ids = entries.map(([id]) => id);
  const parts = distributeLargestRemainder(
    totalCents,
    entries.map(([, s]) => s),
  );
  return zipShares(ids, parts);
}

export function computeExact(
  totalCents: number,
  exact: Record<ID, number>,
): ExpenseShare[] {
  const entries = Object.entries(exact).filter(([, v]) => v !== 0);
  const sum = entries.reduce((acc, [, v]) => acc + v, 0);
  if (sum !== totalCents) {
    throw new SplitError(
      `Girilen tutarların toplamı masraf tutarına eşit olmalı (fark: ${sum - totalCents} kuruş)`,
    );
  }
  if (entries.some(([, v]) => v < 0)) {
    throw new SplitError("Tutarlar negatif olamaz");
  }
  return zipShares(
    entries.map(([id]) => id),
    entries.map(([, v]) => v),
  );
}

export function buildShares(
  mode: SplitMode,
  totalCents: number,
  participantIds: ID[],
  inputs: SplitInputs,
): ExpenseShare[] {
  if (totalCents <= 0) throw new SplitError("Tutar sıfırdan büyük olmalı");
  if (participantIds.length === 0) throw new SplitError("En az bir katılımcı seçilmeli");

  let shares: ExpenseShare[];
  switch (mode) {
    case "equal":
      shares = computeEqual(totalCents, participantIds);
      break;
    case "percentage":
      shares = computePercentage(
        totalCents,
        filterTo(participantIds, inputs.percentages ?? {}),
      );
      break;
    case "shares":
      shares = computeShares(totalCents, filterTo(participantIds, inputs.shares ?? {}));
      break;
    case "exact":
      shares = computeExact(totalCents, filterTo(participantIds, inputs.exact ?? {}));
      break;
  }

  const shareSum = shares.reduce((a, s) => a + s.shareCents, 0);
  if (shareSum !== totalCents) {
    throw new SplitError("Bölüştürme hatası: paylar toplamı tutara eşit değil");
  }
  return shares.sort((a, b) => a.userId.localeCompare(b.userId));
}

function filterTo(ids: ID[], record: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of ids) out[id] = record[id] ?? 0;
  return out;
}

function zipShares(userIds: ID[], cents: number[]): ExpenseShare[] {
  return userIds
    .map((userId, i) => ({ userId, shareCents: cents[i] }))
    .filter((s) => s.shareCents !== 0);
}
