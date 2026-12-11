import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => ({ db: {} as Record<string, unknown> }));

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ getDb: () => db }));

import { findPublicPromotion, scratchPromotion, redeemParticipation, ParticipationPointsRedemptionPendingError, PublicPromotionNotFoundError } from "./public-promotions";

const promotion = {
  id: "promotion-1", partnerId: "partner-1", title: "Quarta do chopp", prizeDescription: "Ganhe um chopp",
  publicCode: "QUARTA", status: "active" as const, startsAt: new Date("2026-10-19T00:00:00Z"), endsAt: new Date("2026-10-20T00:00:00Z"),
  maxParticipationsPerCustomer: 1,
  mainPrizeProbability: 100, pointsPerParticipation: 0, mainPrizeMaxRedemptions: 1, mainPrizeRedemptions: 0,
  createdAt: new Date(), updatedAt: new Date(),
};

function query<T>(result: T) {
  return { from: vi.fn().mockReturnThis(), values: vi.fn().mockReturnThis(), where: vi.fn().mockReturnThis(), for: vi.fn().mockReturnThis(), set: vi.fn().mockReturnThis(), onConflictDoNothing: vi.fn().mockReturnThis(), onConflictDoUpdate: vi.fn().mockReturnThis(), limit: vi.fn().mockResolvedValue(result), returning: vi.fn().mockResolvedValue(result) };
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.restoreAllMocks());

describe("public promotion flow", () => {
  it("only exposes an active promotion", async () => {
    db.select = vi.fn().mockReturnValue(query([promotion]));

    await expect(findPublicPromotion("QUARTA", new Date("2026-10-19T12:00:00Z"))).resolves.toEqual(promotion);

    db.select = vi.fn().mockReturnValue(query([{ ...promotion, status: "ended" as const }]));
    await expect(findPublicPromotion("QUARTA", new Date("2026-10-19T12:00:00Z"))).rejects.toBeInstanceOf(PublicPromotionNotFoundError);
  });

  it("copies the configured prize when the customer scratches", async () => {
    const created = { ...promotion, id: "participation-1", publicToken: "token-1", rewardType: "main_prize" as const, pointsAwarded: 0, status: "pending_registration" as const };
    const select = query([promotion]);
    const insert = query([created]);
    const tx = { select: vi.fn().mockReturnValue(select), insert: vi.fn().mockReturnValue(insert), update: vi.fn().mockReturnValue(query([])) };
    db.transaction = vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx));

    await expect(scratchPromotion(promotion, new Date("2026-10-19T12:00:00Z"))).resolves.toEqual(created);
    expect(insert.values).toHaveBeenCalledWith(expect.objectContaining({
      partnerId: promotion.partnerId,
      promotionId: promotion.id,
      prizeDescription: promotion.prizeDescription,
      status: "pending_registration",
    }));
  });

  it("keeps the promotion active after the final main prize so later scratches can win points", async () => {
    let current = { ...promotion, pointsPerParticipation: 20, status: "active" as "active" | "ended" };
    const participations: Array<Record<string, unknown>> = [];
    const select = query([current]);
    select.limit = vi.fn(async () => [current]);
    const insert = {
      values: vi.fn((values: Record<string, unknown>) => {
        participations.push({ ...values, id: `participation-${participations.length + 1}` });
        return insert;
      }),
      returning: vi.fn(async () => [participations.at(-1)]),
    };
    const update = {
      set: vi.fn((values: { status?: "active" | "ended"; updatedAt: Date }) => {
        current = { ...current, mainPrizeRedemptions: current.mainPrizeRedemptions + 1, status: values.status ?? current.status, updatedAt: values.updatedAt };
        return update;
      }),
      where: vi.fn().mockResolvedValue([]),
    };
    const tx = {
      select: vi.fn().mockReturnValue(select),
      insert: vi.fn().mockReturnValue(insert),
      update: vi.fn().mockReturnValue(update),
    };
    db.transaction = vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx));
    vi.spyOn(Math, "random").mockReturnValue(0);
    const scrapedAt = new Date("2026-10-19T12:00:00Z");

    const mainPrize = await scratchPromotion(current, scrapedAt);
    await expect(scratchPromotion(current, scrapedAt)).resolves.toMatchObject({
      rewardType: "points",
      pointsAwarded: 20,
      prizeDescription: "20 pontos",
    });

    expect(mainPrize.rewardType).toBe("main_prize");
    expect(current.mainPrizeRedemptions).toBe(1);
    expect(current.status).toBe("active");
  });

  it("ends the promotion at the main-prize cap when no points fallback is configured", async () => {
    let current = { ...promotion, status: "active" as "active" | "ended" };
    const select = query([current]);
    select.limit = vi.fn(async () => [current]);
    const created = { ...current, id: "participation-1", rewardType: "main_prize" as const, pointsAwarded: 0, status: "pending_registration" as const };
    const insert = { values: vi.fn().mockReturnThis(), returning: vi.fn().mockResolvedValue([created]) };
    const update = {
      set: vi.fn((values: { status?: "active" | "ended"; updatedAt: Date }) => {
        current = { ...current, mainPrizeRedemptions: current.mainPrizeRedemptions + 1, status: values.status ?? current.status, updatedAt: values.updatedAt };
        return update;
      }),
      where: vi.fn().mockResolvedValue([]),
    };
    const tx = { select: vi.fn().mockReturnValue(select), insert: vi.fn().mockReturnValue(insert), update: vi.fn().mockReturnValue(update) };
    db.transaction = vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx));
    vi.spyOn(Math, "random").mockReturnValue(0);

    await expect(scratchPromotion(current, new Date("2026-10-19T12:00:00Z"))).resolves.toMatchObject({ rewardType: "main_prize" });

    expect(current.mainPrizeRedemptions).toBe(1);
    expect(current.status).toBe("ended");
    expect(update.set).toHaveBeenCalledWith(expect.objectContaining({ status: "ended" }));
  });

  it("reuses the customer within the same partner when redeeming", async () => {
    const customer = { id: "customer-1", partnerId: "partner-1", name: "Ana", phone: "11999999999", createdAt: new Date(), updatedAt: new Date() };
    const participation = { id: "participation-1", partnerId: "partner-1", promotionId: "promotion-1", customerId: null, publicToken: "token-1", prizeDescription: "Ganhe um chopp", rewardType: "main_prize" as const, pointsAwarded: 0, privacyAcceptedAt: null, scrapedAt: new Date(), registeredAt: null, status: "pending_registration" as const, createdAt: new Date(), updatedAt: new Date() };
    const updated = { ...participation, customerId: customer.id, status: "pending_confirmation" as const, registeredAt: new Date(), privacyAcceptedAt: new Date() };
    const participationSelect = query([participation]);
    const tx = {
      select: vi.fn().mockReturnValueOnce(participationSelect).mockReturnValueOnce(query([{ countryCode: "55" }])).mockReturnValueOnce(query([customer])).mockReturnValueOnce(query([{ maxParticipationsPerCustomer: 1 }])),
      insert: vi.fn().mockReturnValue(query([{ participationCount: 1 }])),
      update: vi.fn().mockReturnValue(query([updated])),
    };
    db.transaction = vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx));

    await expect(redeemParticipation("token-1", { name: "Ana", phone: "11999999999" })).resolves.toEqual({ participation: updated, customer });
    expect(participationSelect.for).toHaveBeenCalledWith("update");
    expect(tx.update).toHaveBeenCalledOnce();
    expect(tx.insert).toHaveBeenCalledOnce();
  });

  it("returns the persisted result without repeating credit on a registration retry", async () => {
    const customer = { id: "customer-1", partnerId: "partner-1", name: "Ana", phone: "11999999999", createdAt: new Date(), updatedAt: new Date() };
    const participation = { id: "participation-points", partnerId: "partner-1", promotionId: "promotion-1", customerId: customer.id, publicToken: "points-token", prizeDescription: "20 pontos", rewardType: "points" as const, pointsAwarded: 20, privacyAcceptedAt: new Date(), scrapedAt: new Date(), registeredAt: new Date(), status: "redeemed" as const, createdAt: new Date(), updatedAt: new Date() };
    const participationSelect = query([participation]);
    const tx = {
      select: vi.fn().mockReturnValueOnce(participationSelect).mockReturnValueOnce(query([customer])),
      insert: vi.fn(),
      update: vi.fn(),
    };
    db.transaction = vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx));

    await expect(redeemParticipation("points-token", { name: "Outra pessoa", phone: "11988887777" })).resolves.toEqual({ participation, customer });

    expect(participationSelect.for).toHaveBeenCalledWith("update");
    expect(tx.insert).not.toHaveBeenCalled();
    expect(tx.update).not.toHaveBeenCalled();
  });

  it("credits only the points that fit under the 100-point balance cap", async () => {
    const customer = { id: "customer-1", partnerId: "partner-1", name: "Ana", phone: "11999999999", createdAt: new Date(), updatedAt: new Date() };
    const participation = { id: "participation-points", partnerId: "partner-1", promotionId: "promotion-1", customerId: null, publicToken: "points-token", prizeDescription: "40 pontos", rewardType: "points" as const, pointsAwarded: 40, privacyAcceptedAt: null, scrapedAt: new Date(), registeredAt: null, status: "pending_registration" as const, createdAt: new Date(), updatedAt: new Date() };
    const updated = { ...participation, customerId: customer.id, prizeDescription: "20 pontos", pointsAwarded: 20, status: "redeemed" as const, registeredAt: new Date(), privacyAcceptedAt: new Date() };
    const participationUpdate = { set: vi.fn().mockReturnThis(), where: vi.fn().mockReturnThis(), returning: vi.fn().mockResolvedValue([updated]) };
    const balanceUpdate = { set: vi.fn().mockReturnThis(), where: vi.fn().mockReturnThis(), returning: vi.fn().mockResolvedValue([{ availablePoints: 100 }]) };
    const balanceBootstrap = query([]);
    const usageInsert = query([{ participationCount: 1 }]);
    const ledgerInsert = query([]);
    const tx = {
      select: vi.fn()
        .mockReturnValueOnce(query([participation]))
        .mockReturnValueOnce(query([{ countryCode: "55" }]))
        .mockReturnValueOnce(query([customer]))
        .mockReturnValueOnce(query([{ maxParticipationsPerCustomer: 1 }]))
        .mockReturnValueOnce(query([{ availablePoints: 80 }]))
        .mockReturnValueOnce(query([])),
      insert: vi.fn().mockReturnValueOnce(balanceBootstrap).mockReturnValueOnce(usageInsert).mockReturnValueOnce(ledgerInsert),
      update: vi.fn().mockReturnValueOnce(participationUpdate).mockReturnValueOnce(balanceUpdate),
    };
    db.transaction = vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx));

    await expect(redeemParticipation("points-token", { name: "Ana", phone: "11999999999" })).resolves.toEqual({ participation: updated, customer });

    expect(participationUpdate.set).toHaveBeenCalledWith(expect.objectContaining({ status: "redeemed" }));
    expect(updated).toMatchObject({ prizeDescription: "20 pontos", pointsAwarded: 20, status: "redeemed" });
    expect(balanceUpdate.set).toHaveBeenCalledOnce();
    expect(ledgerInsert.values).toHaveBeenCalledWith(expect.objectContaining({ partnerId: "partner-1", customerId: customer.id, participationId: participation.id, entryType: "earned", pointsDelta: 20, balanceAfter: 100 }));
  });

  it("completes a points participation with zero credit when the balance is already 100", async () => {
    const customer = { id: "customer-1", partnerId: "partner-1", name: "Ana", phone: "11999999999", createdAt: new Date(), updatedAt: new Date() };
    const participation = { id: "participation-points", partnerId: "partner-1", promotionId: "promotion-1", customerId: null, publicToken: "points-token", prizeDescription: "40 pontos", rewardType: "points" as const, pointsAwarded: 40, privacyAcceptedAt: null, scrapedAt: new Date(), registeredAt: null, status: "pending_registration" as const, createdAt: new Date(), updatedAt: new Date() };
    const updated = { ...participation, customerId: customer.id, prizeDescription: "0 pontos", pointsAwarded: 0, status: "redeemed" as const, registeredAt: new Date(), privacyAcceptedAt: new Date() };
    const participationUpdate = { set: vi.fn().mockReturnThis(), where: vi.fn().mockReturnThis(), returning: vi.fn().mockResolvedValue([updated]) };
    const usageInsert = query([{ participationCount: 1 }]);
    const tx = {
      select: vi.fn()
        .mockReturnValueOnce(query([participation]))
        .mockReturnValueOnce(query([{ countryCode: "55" }]))
        .mockReturnValueOnce(query([customer]))
        .mockReturnValueOnce(query([{ maxParticipationsPerCustomer: 1 }]))
        .mockReturnValueOnce(query([{ availablePoints: 100 }]))
        .mockReturnValueOnce(query([])),
      insert: vi.fn().mockReturnValueOnce(query([])).mockReturnValueOnce(usageInsert),
      update: vi.fn().mockReturnValue(participationUpdate),
    };
    db.transaction = vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx));

    await expect(redeemParticipation("points-token", { name: "Ana", phone: "11999999999" })).resolves.toMatchObject({ participation: updated, customer });

    expect(participationUpdate.set).toHaveBeenCalledWith(expect.objectContaining({ pointsAwarded: 0, prizeDescription: "0 pontos", status: "redeemed" }));
    expect(tx.update).toHaveBeenCalledOnce();
    expect(tx.insert).toHaveBeenCalledTimes(2);
  });

  it("does not commit a registration while a points redemption is pending", async () => {
    const customer = { id: "customer-1", partnerId: "partner-1", name: "Ana", phone: "11999999999", createdAt: new Date(), updatedAt: new Date() };
    const participation = { id: "participation-points", partnerId: "partner-1", promotionId: "promotion-1", customerId: null, publicToken: "points-token", prizeDescription: "40 pontos", rewardType: "points" as const, pointsAwarded: 40, privacyAcceptedAt: null, scrapedAt: new Date(), registeredAt: null, status: "pending_registration" as const, createdAt: new Date(), updatedAt: new Date() };
    const tx = {
      select: vi.fn()
        .mockReturnValueOnce(query([participation]))
        .mockReturnValueOnce(query([{ countryCode: "55" }]))
        .mockReturnValueOnce(query([customer]))
        .mockReturnValueOnce(query([{ maxParticipationsPerCustomer: 1 }]))
        .mockReturnValueOnce(query([{ availablePoints: 80 }]))
        .mockReturnValueOnce(query([{ id: "redemption-1" }])),
      insert: vi.fn().mockReturnValue(query([])),
      update: vi.fn(),
    };
    let transactionCommitted = false;
    db.transaction = vi.fn(async (callback: (transaction: typeof tx) => unknown) => {
      const result = await callback(tx);
      transactionCommitted = true;
      return result;
    });

    await expect(redeemParticipation("points-token", { name: "Ana", phone: "11999999999" })).rejects.toBeInstanceOf(ParticipationPointsRedemptionPendingError);

    expect(transactionCommitted).toBe(false);
    expect(tx.update).not.toHaveBeenCalled();
    expect(tx.insert).toHaveBeenCalledOnce();
  });
});
