import { beforeEach, describe, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => ({ db: {} as Record<string, unknown> }));

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ getDb: () => db }));

import { listParticipations, updateParticipationStatus } from "./participations";

describe("participation service", () => {
  beforeEach(() => vi.clearAllMocks());

  it("filters participation queries by the session partner", async () => {
    const query = {
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockResolvedValue([]),
    };
    db.select = vi.fn().mockReturnValue(query);

    await expect(listParticipations("partner-1")).resolves.toEqual([]);
    expect(query.where).toHaveBeenCalledOnce();
  });

  it("keeps a points participation pending while a 100-point redemption reserves the balance", async () => {
    const participation = {
      id: "participation-1",
      partnerId: "partner-1",
      promotionId: "promotion-1",
      customerId: "customer-1",
      rewardType: "points" as const,
      pointsAwarded: 20,
      status: "redeemed" as const,
    };
    const statusUpdate = {
      set: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      returning: vi.fn().mockResolvedValue([participation]),
    };
    const balanceQuery = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      for: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([{ availablePoints: 0 }]),
    };
    const redemptionQuery = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([{ id: "redemption-1" }]),
    };
    const balanceInsert = {
      values: vi.fn().mockReturnThis(),
      onConflictDoUpdate: vi.fn().mockReturnThis(),
      returning: vi.fn().mockResolvedValue([]),
    };
    const tx = {
      update: vi.fn().mockReturnValue(statusUpdate),
      select: vi.fn().mockReturnValueOnce(balanceQuery).mockReturnValueOnce(redemptionQuery),
      insert: vi.fn().mockReturnValue(balanceInsert),
    };
    db.transaction = vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx));

    await expect(updateParticipationStatus("partner-1", "participation-1", "confirm"))
      .rejects.toMatchObject({ code: "POINTS_REDEMPTION_PENDING" });
    expect(tx.insert).not.toHaveBeenCalled();
    expect(balanceQuery.for).toHaveBeenCalledWith("update");
  });
});
