import { Order, type IOrder } from "@/models/Order";
import { User } from "@/models/User";
import { sendOrderEmailFromOrder } from "@/lib/email";

type PayPalAmount = { currency_code: string; value: string };
type PayPalCapture = { id: string; status: string; amount: PayPalAmount };
type PayPalOrder = {
  id: string;
  status?: string;
  links?: { rel: string; href: string }[];
  purchase_units?: { payments?: { captures?: PayPalCapture[] } }[];
};

export function isPayPalConfigured() {
  return Boolean(
    process.env.PAYPAL_CLIENT_ID &&
    process.env.PAYPAL_CLIENT_SECRET &&
    process.env.PAYPAL_WEBHOOK_ID &&
    (!process.env.PAYPAL_MODE || ["sandbox", "live"].includes(process.env.PAYPAL_MODE))
  );
}

async function paypalRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (!isPayPalConfigured()) throw new Error("PayPal configuration is incomplete");
  const base = process.env.PAYPAL_MODE === "live"
    ? "https://api-m.paypal.com"
    : "https://api-m.sandbox.paypal.com";
  const credentials = Buffer.from(
    `${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`
  ).toString("base64");
  const tokenResponse = await fetch(`${base}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(15000),
  });
  if (!tokenResponse.ok) throw new Error(`PayPal authentication failed (${tokenResponse.status})`);
  const { access_token } = await tokenResponse.json();
  const response = await fetch(base + path, {
    ...options,
    headers: {
      Authorization: `Bearer ${access_token}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json();
  if (!response.ok) {
    if (path.endsWith("/capture") &&
        result.details?.some((detail: { issue: string }) => detail.issue === "ORDER_ALREADY_CAPTURED")) {
      return paypalRequest<T>(path.replace(/\/capture$/, ""));
    }
    throw new Error(`PayPal request failed (${response.status})`);
  }
  return result;
}

export async function createPayPalOrder(order: IOrder, origin: string) {
  const result = await paypalRequest<PayPalOrder>("/v2/checkout/orders", {
    method: "POST",
    headers: { "PayPal-Request-Id": `create-${order.id}` },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [{
        custom_id: order.id,
        amount: { currency_code: "USD", value: order.paypalAmount },
      }],
      payment_source: {
        paypal: {
          experience_context: {
            shipping_preference: "NO_SHIPPING",
            user_action: "PAY_NOW",
            return_url: new URL("/checkout/paypal", origin).href,
            cancel_url: new URL("/checkout?paypal=cancelled", origin).href,
          },
        },
      },
    }),
  });
  const approvalUrl = result.links?.find(({ rel }) => rel === "payer-action" || rel === "approve")?.href;
  if (!result.id || !approvalUrl) throw new Error("PayPal did not return an approval link");
  await Order.updateOne({ _id: order._id }, { $set: { paypalOrderId: result.id } });
  return approvalUrl;
}

export async function completePayPalPayment(order: IOrder, capture: PayPalCapture) {
  if (capture.status !== "COMPLETED" || !capture.id ||
      capture.amount?.currency_code !== "USD" ||
      !/^\d+(?:\.\d{1,2})?$/.test(capture.amount.value) ||
      !order.paypalAmount ||
      Number(capture.amount.value).toFixed(2) !== order.paypalAmount) {
    return false;
  }

  const updated = await Order.findOneAndUpdate(
    { _id: order._id, paypalOrderId: order.paypalOrderId, paymentStatus: { $in: ["pending", "failed"] } },
    [{
      $set: {
        paymentStatus: "paid",
        paymentId: capture.id,
        status: { $cond: [{ $eq: ["$status", "pending"] }, "confirmed", "$status"] },
      },
    }],
    { new: true }
  );
  if (updated) {
    try {
      const user = await User.findById(updated.user).select("email");
      await sendOrderEmailFromOrder(updated.toObject(), user?.email);
    } catch (error) {
      console.error("PayPal order email failed", error);
    }
    return true;
  }
  return Boolean(await Order.exists({ _id: order._id, paymentId: capture.id, paymentStatus: "paid" }));
}

export async function failPayPalPayment(order: IOrder) {
  await Order.updateOne(
    { _id: order._id, paypalOrderId: order.paypalOrderId, paymentMethod: "paypal", paymentStatus: "pending" },
    { $set: { paymentStatus: "failed" } }
  );
}

export async function reconcilePayPalPayment(order: IOrder) {
  if (!order.paypalOrderId) throw new Error("PayPal order ID is missing");
  const result = await paypalRequest<PayPalOrder>(
    `/v2/checkout/orders/${encodeURIComponent(order.paypalOrderId)}`
  );
  if (result.id !== order.paypalOrderId) throw new Error("PayPal order ID mismatch");

  const captures = result.purchase_units?.flatMap((unit) => unit.payments?.captures ?? []) ?? [];
  const completed = captures.find((capture) => capture.status === "COMPLETED");
  if (completed) {
    if (!(await completePayPalPayment(order, completed))) {
      throw new Error("PayPal capture could not be reconciled");
    }
  } else if (result.status === "VOIDED" || (captures.length > 0 &&
      captures.every((capture) => ["DECLINED", "DENIED", "FAILED"].includes(capture.status)))) {
    await failPayPalPayment(order);
  }

  return result.status;
}

export async function capturePayPalOrder(order: IOrder) {
  if (order.paymentStatus === "paid") return true;
  if (order.paymentStatus !== "pending" || order.status === "cancelled" || !order.paypalOrderId) return false;

  const result = await paypalRequest<PayPalOrder>(
    `/v2/checkout/orders/${encodeURIComponent(order.paypalOrderId)}/capture`,
    { method: "POST", headers: { "PayPal-Request-Id": `capture-${order.id}` } }
  );
  const capture = result.purchase_units?.[0]?.payments?.captures?.[0];
  if (result.id !== order.paypalOrderId || !capture) return false;
  if (["DECLINED", "DENIED", "FAILED"].includes(capture.status)) {
    await failPayPalPayment(order);
    return false;
  }
  return completePayPalPayment(order, capture);
}

export type PayPalWebhookEvent = {
  event_type?: string;
  resource?: PayPalCapture & {
    order_id?: string;
    purchase_units?: PayPalOrder["purchase_units"];
    supplementary_data?: { related_ids?: { order_id?: string } };
    links?: { rel: string; href: string }[];
  };
};

export async function verifyPayPalWebhook(headers: Headers, rawEvent: string) {
  const signature = {
    auth_algo: headers.get("paypal-auth-algo"),
    cert_url: headers.get("paypal-cert-url"),
    transmission_id: headers.get("paypal-transmission-id"),
    transmission_sig: headers.get("paypal-transmission-sig"),
    transmission_time: headers.get("paypal-transmission-time"),
  };
  if (Object.values(signature).some((value) => !value)) return false;

  const payload = JSON.stringify({ ...signature, webhook_id: process.env.PAYPAL_WEBHOOK_ID });
  const result = await paypalRequest<{ verification_status: string }>("/v1/notifications/verify-webhook-signature", {
    method: "POST",
    body: `${payload.slice(0, -1)},"webhook_event":${rawEvent}}`,
  });
  return result.verification_status === "SUCCESS";
}
