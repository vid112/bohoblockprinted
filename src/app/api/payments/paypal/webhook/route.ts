import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { capturePayPalOrder, completePayPalPayment, isPayPalConfigured, verifyPayPalWebhook, type PayPalWebhookEvent } from "@/lib/paypal";
import { Order } from "@/models/Order";

export async function POST(request: NextRequest) {
  if (!isPayPalConfigured()) {
    return NextResponse.json({ error: "PayPal is unavailable." }, { status: 503 });
  }
  const rawEvent = await request.text();
  let event: PayPalWebhookEvent;
  try {
    event = JSON.parse(rawEvent);
  } catch {
    return NextResponse.json({ error: "Invalid webhook event." }, { status: 400 });
  }
  if (!event?.event_type || !event.resource) {
    return NextResponse.json({ error: "Invalid webhook event." }, { status: 400 });
  }
  try {
    if (!(await verifyPayPalWebhook(request.headers, rawEvent))) {
      return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });
    }
    const approved = event.event_type === "CHECKOUT.ORDER.APPROVED";
    const completed = event.event_type === "PAYMENT.CAPTURE.COMPLETED";
    const paypalOrderId = approved
      ? event.resource.id
      : event.resource.supplementary_data?.related_ids?.order_id;
    if ((approved || completed) && typeof paypalOrderId === "string") {
      await connectDB();
      const order = await Order.findOne({ paypalOrderId, paymentMethod: "paypal" });
      if (order && approved) await capturePayPalOrder(order);
      if (order && completed && !(await completePayPalPayment(order, event.resource))) {
        return NextResponse.json({ error: "Capture could not be reconciled." }, { status: 409 });
      }
    }
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("PayPal webhook failed", error);
    return NextResponse.json({ error: "Webhook processing failed." }, { status: 502 });
  }
}
