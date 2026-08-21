import type { Expense, ID, Settlement } from "./types";
import { simplifyDebts, type Transfer } from "./simplify";

export interface PairDebt {
  fromUserId: ID;
  toUserId: ID;
  amountCents: number;
}

export interface BalanceResult {
  netByUser: Record<ID, number>;
  pairs: PairDebt[];
  simplified: Transfer[];
}

export function isActiveExpense(e: Expense): boolean {
  return !e.deletedAt;
}

export function computeGroupBalances(
  expenses: Expense[],
  settlements: Settlement[],
): BalanceResult {
  const pairMap = new Map<string, number>();

  const addDebt = (from: ID, to: ID, amount: number) => {
    if (from === to || amount === 0) return;
    const key = `${from}>${to}`;
    pairMap.set(key, (pairMap.get(key) ?? 0) + amount);
  };

  for (const expense of expenses.filter(isActiveExpense)) {
    const payers = [...expense.payers]
      .filter((p) => p.paidCents > 0)
      .sort((a, b) => a.userId.localeCompare(b.userId));
    const shares = [...expense.shares].sort((a, b) =>
      a.userId.localeCompare(b.userId),
    );

    const remainingCredit = new Map<ID, number>(
      payers.map((p) => [p.userId, p.paidCents]),
    );

    for (const share of shares) {
      const ownCredit = Math.min(
        share.shareCents,
        remainingCredit.get(share.userId) ?? 0,
      );
      remainingCredit.set(share.userId, (remainingCredit.get(share.userId) ?? 0) - ownCredit);
      let owed = share.shareCents - ownCredit;

      for (const payer of payers) {
        if (owed <= 0) break;
        if (payer.userId === share.userId) continue;
        const portion = Math.min(owed, remainingCredit.get(payer.userId) ?? 0);
        if (portion <= 0) continue;
        addDebt(share.userId, payer.userId, portion);
        remainingCredit.set(payer.userId, (remainingCredit.get(payer.userId) ?? 0) - portion);
        owed -= portion;
      }
    }
  }

  for (const s of settlements.filter((x) => !x.deletedAt)) {
    addDebt(s.fromUserId, s.toUserId, -s.amountCents);
  }

  const netByUser: Record<ID, number> = {};
  const bump = (id: ID, delta: number) => {
    netByUser[id] = (netByUser[id] ?? 0) + delta;
  };
  for (const [key, amount] of pairMap) {
    const [from, to] = key.split(">");
    bump(from, -amount);
    bump(to, amount);
  }

  const pairs = mergePairs(pairMap);
  const simplified = simplifyDebts(netByUser);
  return { netByUser, pairs, simplified };
}

function mergePairs(pairMap: Map<string, number>): PairDebt[] {
  const result: PairDebt[] = [];
  const seen = new Set<string>();

  for (const [key, amount] of pairMap) {
    if (seen.has(key)) continue;
    const [from, to] = key.split(">");
    const reverseKey = `${to}>${from}`;
    seen.add(key);
    seen.add(reverseKey);
    const reverseAmount = pairMap.get(reverseKey) ?? 0;
    const net = amount - reverseAmount;
    if (net > 0) {
      result.push({ fromUserId: from, toUserId: to, amountCents: net });
    } else if (net < 0) {
      result.push({ fromUserId: to, toUserId: from, amountCents: -net });
    }
  }

  return result.sort(
    (a, b) =>
      b.amountCents - a.amountCents ||
      a.fromUserId.localeCompare(b.fromUserId),
  );
}

export function netForUser(result: BalanceResult, userId: ID): number {
  return result.netByUser[userId] ?? 0;
}

export function outstandingBetween(
  result: BalanceResult,
  fromUserId: ID,
  toUserId: ID,
): number {
  const direct = result.pairs.find(
    (p) =>
      (p.fromUserId === fromUserId && p.toUserId === toUserId) ||
      (p.fromUserId === toUserId && p.toUserId === fromUserId),
  );
  if (!direct) return 0;
  return direct.fromUserId === fromUserId
    ? direct.amountCents
    : -direct.amountCents;
}
