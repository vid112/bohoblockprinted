import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { capturePayPalOrder, isPayPalConfigured } from "@/lib/paypal";
import { Order } from "@/models/Order";

export function GET() {
  return NextResponse.json({ enabled: isPayPalConfigured() });
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Sign in to confirm your payment." }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    if (typeof body?.token !== "string" || !/^[a-z0-9]{1,64}$/i.test(body.token)) {
      return NextResponse.json({ error: "Invalid PayPal order ID." }, { status: 400 });
    }

    await connectDB();
    const order = await Order.findOne({
      paypalOrderId: body.token,
      paymentMethod: "paypal",
      user: session.user.id,
    });
    if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });

    const paid = await capturePayPalOrder(order);
    if (!paid) {
      return NextResponse.json({ error: "PayPal has not confirmed your payment yet." }, { status: 409 });
    }
    return NextResponse.json({ orderNumber: order.orderNumber });
  } catch (error) {
    console.error("PayPal capture failed", error);
    return NextResponse.json({ error: "Could not confirm your PayPal payment. Please try again." }, { status: 502 });
  }
}
