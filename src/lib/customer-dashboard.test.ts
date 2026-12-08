import { beforeEach, describe, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => ({ db: {} as Record<string, unknown> }));

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ getDb: () => db }));

import { getCustomerDashboard } from "./customer-dashboard";
import { getCustomerPointsDashboard } from "./customer-points";

function query<T>(result: T) {
  const promise = Promise.resolve(result);
  const builder = {
    from: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    groupBy: vi.fn().mockReturnThis(),
    limit: vi.fn(() => promise),
    orderBy: vi.fn(() => promise),
    then: promise.then.bind(promise),
  };
  return builder;
}

beforeEach(() => vi.clearAllMocks());

describe("new customer dashboard with pre-registered points", () => {
  it("shows existing partner points for clienteteste@gmail.com with no promotion history", async () => {
    const account = { id: "new-account-1", email: "clienteteste@gmail.com" };
    const balance = {
      partnerId: "partner-1",
      partnerName: "Restaurante teste 1",
      availablePoints: 40,
      updatedAt: new Date("2026-12-08T12:00:00Z"),
    };
    db.select = vi.fn()
      .mockReturnValueOnce(query([{ firstName: "Cliente", lastName: "Teste" }]))
      .mockReturnValueOnce(query([]))
      .mockReturnValueOnce(query([]))
      .mockReturnValueOnce(query([balance]))
      .mockReturnValueOnce(query([]))
      .mockReturnValueOnce(query([]));

    const dashboard = await getCustomerDashboard(account.id);
    const points = await getCustomerPointsDashboard(account.id);

    expect(dashboard).toMatchObject({
      account: { firstName: "Cliente", lastName: "Teste" },
      history: [],
      redeemedByPartner: [],
    });
    expect(points.balances).toEqual([balance]);
  });
});
