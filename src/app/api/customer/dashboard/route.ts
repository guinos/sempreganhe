import { NextResponse } from "next/server";
import { CustomerSessionError, requireCustomerSession } from "@/lib/customer-auth";
import { getCustomerDashboard } from "@/lib/customer-dashboard";

export async function GET() {
  try {
    const { customerAccountId } = await requireCustomerSession();
    return noStoreJson(await getCustomerDashboard(customerAccountId));
  } catch (error) {
    if (error instanceof CustomerSessionError) return noStoreJson({ error: "Unauthorized" }, { status: 401 });
    return noStoreJson({ error: "Não foi possível carregar seu painel." }, { status: 500 });
  }
}

function noStoreJson(body: unknown, init?: ResponseInit) {
  const response = NextResponse.json(body, init);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
