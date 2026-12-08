import { beforeEach, describe, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => ({ db: {} as Record<string, unknown> }));

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ getDb: () => db }));

import { updatePointRedemption } from "./point-redemptions";

const redemption = {
  id: "redemption-1",
  partnerId: "partner-1",
  customerId: "customer-1",
  pointsCost: 100,
  status: "rejected" as const,
};

beforeEach(() => vi.clearAllMocks());

describe("point redemption decisions", () => {
  it("restores a rejected 100-point redemption without exceeding the balance cap", async () => {
    const redemptionUpdate = {
      set: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      returning: vi.fn().mockResolvedValue([redemption]),
    };
    const balanceUpdate = {
      set: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      returning: vi.fn().mockResolvedValue([{ availablePoints: 100 }]),
    };
    const ledgerInsert = { values: vi.fn().mockResolvedValue(undefined) };
    const tx = {
      update: vi.fn().mockReturnValueOnce(redemptionUpdate).mockReturnValueOnce(balanceUpdate),
      insert: vi.fn().mockReturnValue(ledgerInsert),
    };
    db.transaction = vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx));

    await expect(updatePointRedemption("partner-1", "redemption-1", "reject", "user-1"))
      .resolves.toEqual(redemption);

    expect(balanceUpdate.where).toHaveBeenCalledOnce();
    expect(ledgerInsert.values).toHaveBeenCalledWith(expect.objectContaining({
      partnerId: "partner-1",
      customerId: "customer-1",
      redemptionId: "redemption-1",
      entryType: "released",
      pointsDelta: 100,
      balanceAfter: 100,
    }));
  });

  it("does not refund points when the redemption is confirmed", async () => {
    const confirmed = { ...redemption, status: "confirmed" as const };
    const redemptionUpdate = {
      set: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      returning: vi.fn().mockResolvedValue([confirmed]),
    };
    const tx = { update: vi.fn().mockReturnValue(redemptionUpdate), insert: vi.fn() };
    db.transaction = vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx));

    await expect(updatePointRedemption("partner-1", "redemption-1", "confirm", "user-1"))
      .resolves.toEqual(confirmed);
    expect(tx.update).toHaveBeenCalledOnce();
    expect(tx.insert).not.toHaveBeenCalled();
  });
});
