import { revalidatePath } from "next/cache";
import { applyEvent, readEvent } from "@/lib/stripe";

/*
  Stripe calls this when a card payment succeeds or fails. The signature is
  checked against STRIPE_WEBHOOK_SECRET before anything is read, so nobody
  else can mark a client as paid. Stripe retries when this answers with an
  error, and the app ignores a payment it has already recorded.
*/

export async function POST(request: Request): Promise<Response> {
  const body = await request.text();
  if (body.length > 1_000_000) return new Response("Too large", { status: 413 });

  let facts;
  try {
    facts = readEvent(body, request.headers.get("stripe-signature"));
  } catch (error) {
    console.error("[stripe] webhook refused:", error instanceof Error ? error.message : error);
    return new Response("Bad signature", { status: 400 });
  }
  if (!facts) return Response.json({ received: true, result: "ignored" });

  try {
    const result = await applyEvent(facts);
    if (result === "unknown client") console.error(`[stripe] ${facts.type} ${facts.id}: no client matches this payment`);
    if (result === "applied") revalidatePath("/admin", "layout");
    return Response.json({ received: true, result });
  } catch (error) {
    console.error(`[stripe] ${facts.type} ${facts.id} could not be recorded:`, error instanceof Error ? error.message : error);
    /* An error status makes Stripe try again later. */
    return new Response("Could not record the payment", { status: 500 });
  }
}
