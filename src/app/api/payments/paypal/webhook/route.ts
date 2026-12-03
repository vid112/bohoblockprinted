import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { capturePayPalOrder, completePayPalPayment, failPayPalPayment, isPayPalConfigured, verifyPayPalWebhook, type PayPalWebhookEvent } from "@/lib/paypal";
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
  if (typeof event?.event_type !== "string" || !event.resource || typeof event.resource !== "object") {
    return NextResponse.json({ error: "Invalid webhook event." }, { status: 400 });
  }
  try {
    if (!(await verifyPayPalWebhook(request.headers, rawEvent))) {
      return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });
    }
    const approved = event.event_type === "CHECKOUT.ORDER.APPROVED";
    const captureCompleted = event.event_type === "PAYMENT.CAPTURE.COMPLETED";
    const checkoutCompleted = event.event_type === "CHECKOUT.ORDER.COMPLETED";
    const checkoutFailed = ["CHECKOUT.ORDER.DECLINED", "CHECKOUT.ORDER.VOIDED"].includes(event.event_type);
    const captureFailed = ["PAYMENT.CAPTURE.DENIED", "PAYMENT.CAPTURE.DECLINED",
      "CHECKOUT.PAYMENT-APPROVAL.REVERSED"].includes(event.event_type);
    if (approved || captureCompleted || checkoutCompleted || checkoutFailed || captureFailed) {
      const resource = event.resource;
      const orderLink = resource.links?.find(({ rel }) => rel === "up")?.href;
      const paypalOrderId = approved || checkoutCompleted || checkoutFailed
        ? resource.id
        : resource.order_id ?? resource.supplementary_data?.related_ids?.order_id ??
          orderLink?.match(/\/v2\/checkout\/orders\/([a-z0-9]+)$/i)?.[1];
      if (typeof paypalOrderId !== "string" || !/^[a-z0-9]{1,64}$/i.test(paypalOrderId)) {
        return NextResponse.json({ error: "PayPal order ID is missing." }, { status: 400 });
      }
      await connectDB();
      const order = await Order.findOne({ paypalOrderId, paymentMethod: "paypal" });
      if (order && approved) await capturePayPalOrder(order);
      if (order && (checkoutFailed || captureFailed)) await failPayPalPayment(order);
      if (order && (captureCompleted || checkoutCompleted)) {
        const capture = captureCompleted
          ? resource
          : resource.purchase_units?.flatMap((unit) => unit.payments?.captures ?? [])
            .find((entry) => entry.status === "COMPLETED");
        if (!capture || !(await completePayPalPayment(order, capture))) {
          return NextResponse.json({ error: "Capture could not be reconciled." }, { status: 409 });
        }
      }
    }
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("PayPal webhook failed", error);
    return NextResponse.json({ error: "Webhook processing failed." }, { status: 502 });
  }
}
