import { NextResponse } from "next/server";
import { customerRegistrationSchema, findPublicPartnerWhatsapp, findPublicParticipation, ParticipationLimitReachedError, ParticipationNotFoundError, ParticipationPointsLimitError, ParticipationPointsRedemptionPendingError, ParticipationRejectedError, redeemParticipation } from "@/lib/public-promotions";
import { InvalidPhoneError } from "@/lib/phone";

type Context = { params: Promise<{ token: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    const participation = await findPublicParticipation((await context.params).token);
    return NextResponse.json({ participation: { status: participation.status } });
  } catch (error) {
    if (error instanceof ParticipationNotFoundError) return NextResponse.json({ error: "Participation not found" }, { status: 404 });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: Request, context: Context) {
  try {
    const input = customerRegistrationSchema.parse(await request.json());
    const result = await redeemParticipation((await context.params).token, input);
    const whatsapp = await findPublicPartnerWhatsapp(result.participation.partnerId);
    return NextResponse.json({
      participation: {
        status: result.participation.status,
        prizeDescription: result.participation.prizeDescription,
        rewardType: result.participation.rewardType,
        pointsAwarded: result.participation.pointsAwarded,
        whatsappCountryCode: whatsapp?.countryCode ?? null,
        whatsappPhone: whatsapp?.phone ?? null,
      },
      customer: { name: result.customer.name },
    });
  } catch (error) {
    if (error instanceof ParticipationNotFoundError) return NextResponse.json({ error: "Participation not found" }, { status: 404 });
    if (error instanceof ParticipationLimitReachedError) return NextResponse.json({ error: "Este cliente já atingiu o limite desta promoção." }, { status: 409 });
    if (error instanceof ParticipationPointsLimitError) return NextResponse.json({ error: "O saldo deste cliente não pode ultrapassar 100 pontos." }, { status: 409 });
    if (error instanceof ParticipationPointsRedemptionPendingError) return NextResponse.json({ error: "Resolva o resgate de pontos pendente antes de receber novos pontos." }, { status: 409 });
    if (error instanceof ParticipationRejectedError) return NextResponse.json({ error: "Este resgate foi recusado pelo parceiro." }, { status: 409 });
    if (error instanceof InvalidPhoneError) return NextResponse.json({ error: "Informe um telefone válido." }, { status: 400 });
    if (error instanceof SyntaxError || (error instanceof Error && error.name === "ZodError")) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
