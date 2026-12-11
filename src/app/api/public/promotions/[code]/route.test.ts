import { beforeEach, describe, expect, it, vi } from "vitest";

const { findPublicPromotion, scratchPromotion, findPublicPartnerWhatsapp } = vi.hoisted(() => ({
  findPublicPromotion: vi.fn(),
  scratchPromotion: vi.fn(),
  findPublicPartnerWhatsapp: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/public-promotions", () => ({ findPublicPromotion, scratchPromotion, findPublicPartnerWhatsapp }));

import { POST } from "./route";

beforeEach(() => {
  vi.clearAllMocks();
  findPublicPromotion.mockResolvedValue({ partnerId: "partner-1" });
  scratchPromotion.mockResolvedValue({ publicToken: "token-1", status: "pending_registration", prizeDescription: "40 pontos", rewardType: "points", pointsAwarded: 40 });
  findPublicPartnerWhatsapp.mockResolvedValue({ countryCode: "55", phone: "11999999999" });
});

describe("public promotion scratch route", () => {
  it("does not reveal prize details before participation registration", async () => {
    const response = await POST(new Request("http://localhost/api/public/promotions/CODE", { method: "POST" }), { params: Promise.resolve({ code: "CODE" }) });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ participation: { publicToken: "token-1", status: "pending_registration" } });
  });
});
