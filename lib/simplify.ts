import type { ID } from "./types";

export interface Transfer {
  fromUserId: ID;
  toUserId: ID;
  amountCents: number;
}

export function simplifyDebts(netByUser: Record<ID, number>): Transfer[] {
  const creditors: Array<{ id: ID; amount: number }> = [];
  const debtors: Array<{ id: ID; amount: number }> = [];

  for (const [id, net] of Object.entries(netByUser)) {
    if (net > 0) creditors.push({ id, amount: net });
    else if (net < 0) debtors.push({ id, amount: -net });
  }

  creditors.sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));
  debtors.sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));

  const transfers: Transfer[] = [];
  let ci = 0;
  let di = 0;

  while (ci < creditors.length && di < debtors.length) {
    const credit = creditors[ci];
    const debt = debtors[di];
    const amount = Math.min(credit.amount, debt.amount);

    if (amount > 0) {
      transfers.push({
        fromUserId: debt.id,
        toUserId: credit.id,
        amountCents: amount,
      });
    }

    credit.amount -= amount;
    debt.amount -= amount;

    if (credit.amount === 0) ci++;
    if (debt.amount === 0) di++;
  }

  return transfers;
}
