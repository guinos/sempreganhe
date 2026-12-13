import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireCustomerSession, getCustomerDashboard, CustomerSessionError } = vi.hoisted(() => ({
  requireCustomerSession: vi.fn(),
  getCustomerDashboard: vi.fn(),
  CustomerSessionError: class extends Error {},
}));

vi.mock("@/lib/customer-auth", () => ({ requireCustomerSession, CustomerSessionError }));
vi.mock("@/lib/customer-dashboard", () => ({ getCustomerDashboard }));

import { GET } from "./route";

beforeEach(() => {
  vi.clearAllMocks();
  requireCustomerSession.mockResolvedValue({ customerAccountId: "account-1" });
  getCustomerDashboard.mockResolvedValue({ account: null, history: [], redeemedByPartner: [] });
});

describe("customer dashboard route caching", () => {
  it("marks authenticated dashboard responses private and non-cacheable", async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ account: null, history: [], redeemedByPartner: [] });
    expect(getCustomerDashboard).toHaveBeenCalledWith("account-1");
  });

  it("marks unauthorized responses non-cacheable", async () => {
    requireCustomerSession.mockRejectedValue(new CustomerSessionError());

    const response = await GET();

    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("marks internal-error responses non-cacheable", async () => {
    getCustomerDashboard.mockRejectedValue(new Error("failure"));

    const response = await GET();

    expect(response.status).toBe(500);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
});
