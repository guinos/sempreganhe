import { beforeEach, describe, expect, it, vi } from "vitest";

const { findPublicParticipation, redeemParticipation, findPublicPartnerWhatsapp, ParticipationPointsLimitError, ParticipationPointsRedemptionPendingError } = vi.hoisted(() => ({
  findPublicParticipation: vi.fn(),
  redeemParticipation: vi.fn(),
  findPublicPartnerWhatsapp: vi.fn(),
  ParticipationPointsLimitError: class extends Error {},
  ParticipationPointsRedemptionPendingError: class extends Error {},
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/public-promotions", () => ({
  customerRegistrationSchema: { parse: (value: unknown) => value },
  findPublicParticipation,
  redeemParticipation,
  findPublicPartnerWhatsapp,
  ParticipationPointsLimitError,
  ParticipationPointsRedemptionPendingError,
}));

import { GET, POST } from "./route";

const context = { params: Promise.resolve({ token: "token-1" }) };
const participation = { status: "redeemed", prizeDescription: "40 pontos", rewardType: "points", pointsAwarded: 40, partnerId: "partner-1" };

function request(body?: unknown) {
  return new Request("http://localhost/api/public/participations/token-1", {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  findPublicParticipation.mockResolvedValue({ status: "pending_confirmation", prizeDescription: "40 pontos", rewardType: "points", pointsAwarded: 40 });
  redeemParticipation.mockResolvedValue({ participation, customer: { name: "Cliente Teste" } });
  findPublicPartnerWhatsapp.mockResolvedValue({ countryCode: "55", phone: "11999999999" });
});

describe("public participation routes", () => {
  it("keeps prize details out of the status polling response", async () => {
    const response = await GET(request(), context);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ participation: { status: "pending_confirmation" } });
  });

  it("reveals the points outcome only after customer registration succeeds", async () => {
    const response = await POST(request({ name: "Cliente Teste", phone: "11999999999" }), context);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      participation: {
        status: "redeemed",
        prizeDescription: "40 pontos",
        rewardType: "points",
        pointsAwarded: 40,
        whatsappCountryCode: "55",
        whatsappPhone: "11999999999",
      },
      customer: { name: "Cliente Teste" },
    });
  });
});
