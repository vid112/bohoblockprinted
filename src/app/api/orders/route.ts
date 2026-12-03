import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { connectDB } from "@/lib/db";
import { Order } from "@/models/Order";
import { Coupon } from "@/models/Coupon";
import { Product } from "@/models/Product";
import { User } from "@/models/User";
import { authOptions } from "@/lib/auth";
import { sendOrderEmailFromOrder } from "@/lib/email";
import { sendOrderConfirmedSMS } from "@/lib/sms";
import { z } from "zod";
import { inrToUsd, paypalUsdAmount, usdToInr } from "@/lib/public-pricing";
import { getChoicePrice, getProductPurchaseOptions } from "@/lib/product-purchase-options";
import { createPayPalOrder, failPayPalPayment, isPayPalConfigured } from "@/lib/paypal";
import type { Product as CatalogProduct } from "@/types";
import { isValidObjectId } from "mongoose";

const orderSchema = z.object({
  items: z.array(
    z.object({
      productId: z.string(),
      name: z.string(),
      image: z.string(),
      quantity: z.number().min(1),
      size: z.string(),
      color: z.string(),
      fabric: z.string().optional(),
      price: z.number(),
      currency: z.enum(["INR", "USD"]).optional(),
    })
  ),
  shippingAddress: z.object({
    fullName: z.string().min(2),
    phone: z.string().min(10),
    addressLine1: z.string().min(5),
    addressLine2: z.string().optional(),
    city: z.string().min(2),
    state: z.string().min(2),
    pincode: z.string().length(6),
  }),
  paymentMethod: z.enum(["cod", "razorpay", "paypal"]),
  couponCode: z.string().optional(),
});

function generateOrderNumber(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `AP${timestamp}${random}`;
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Please sign in before placing an order." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const data = orderSchema.parse(body);

    const payingWithPayPal = data.paymentMethod === "paypal";
    if (payingWithPayPal && !isPayPalConfigured()) {
      return NextResponse.json({ error: "PayPal is currently unavailable." }, { status: 503 });
    }

    await connectDB();

    const currency = data.items[0]?.currency || "INR";
    if (payingWithPayPal) {
      if (!data.items.length || data.items.some((item) =>
        !isValidObjectId(item.productId) ||
        (item.currency || "INR") !== currency ||
        !Number.isSafeInteger(item.quantity)
      )) {
        return NextResponse.json({ error: "Please review the items in your cart." }, { status: 400 });
      }

      const catalog = await Product.find({
        _id: { $in: data.items.map((item) => item.productId) },
        isActive: true,
      }).lean();
      const products = new Map(catalog.map((product) => [String(product._id), product]));
      const quantities = new Map<string, number>();
      for (const item of data.items) {
        const product = products.get(item.productId);
        const quantity = (quantities.get(item.productId) || 0) + item.quantity;
        quantities.set(item.productId, quantity);
        if (!product || quantity > product.totalStock ||
            (currency === "USD" && product.currency !== "USD")) {
          return NextResponse.json({ error: "An item in your cart is unavailable. Please review your cart." }, { status: 409 });
        }
        const pricedProduct = product as unknown as CatalogProduct;
        const options = getProductPurchaseOptions(pricedProduct);
        const size = options.sizes.find((choice) => choice.value === item.size);
        const fabric = options.fabrics.find((choice) => choice.value === item.fabric);
        const catalogPrice = getChoicePrice(pricedProduct.price, size, fabric);
        const price = currency === "INR" && product.currency === "USD"
          ? usdToInr(catalogPrice)
          : catalogPrice;
        if (!size || (options.fabrics.length && !fabric) || price <= 0 || item.price !== price) {
          return NextResponse.json({ error: "An item or price has changed. Please add it to your cart again." }, { status: 409 });
        }
        item.name = product.name;
        item.image = product.images[0];
        item.color = product.variants.find((variant) => variant.color && variant.color !== "As Shown")?.color || "As Shown";
        item.fabric = fabric?.value || product.material;
        item.price = price;
      }
    }
    const freeShippingThreshold = currency === "USD" ? 75 : 999;
    const shippingCharge = currency === "USD" ? 8 : 99;
    const subtotal = data.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    let discount = 0;
    let paypalCouponFilter;

    if (data.couponCode) {
      const coupon = await Coupon.findOne({
        code: data.couponCode.toUpperCase(),
        isActive: true,
      });

      const convertCouponMoney = (amount: number) =>
        currency === "USD" ? inrToUsd(amount) : amount;
      const minOrderAmount = coupon
        ? convertCouponMoney(coupon.minOrderAmount)
        : 0;

      const available = coupon && (!payingWithPayPal || (
        (!coupon.expiresAt || coupon.expiresAt >= new Date()) &&
        (!coupon.usageLimit || coupon.usedCount < coupon.usageLimit)
      ));

      if (coupon && available && subtotal >= minOrderAmount) {
        if (coupon.discountType === "percentage") {
          discount = (subtotal * coupon.discountValue) / 100;
          if (coupon.maxDiscount) {
            discount = Math.min(
              discount,
              convertCouponMoney(coupon.maxDiscount)
            );
          }
        } else {
          discount = convertCouponMoney(coupon.discountValue);
        }
        if (payingWithPayPal) {
          discount = Math.min(subtotal, currency === "USD" ? Math.round(discount * 100) / 100 : Math.round(discount));
          paypalCouponFilter = coupon.usageLimit
            ? { _id: coupon._id, usedCount: { $lt: coupon.usageLimit } }
            : { _id: coupon._id };
        } else {
          coupon.usedCount += 1;
          await coupon.save();
        }
      } else if (payingWithPayPal) {
        return NextResponse.json({ error: "This coupon is unavailable for your order." }, { status: 409 });
      }
    }

    const shippingCost = subtotal >= freeShippingThreshold ? 0 : shippingCharge;
    const tax =
      currency === "USD"
        ? Math.round((subtotal - discount) * 0.05 * 100) / 100
        : Math.round((subtotal - discount) * 0.05);
    const total = Math.round((subtotal - discount + shippingCost + tax) * 100) / 100;

    const order = await Order.create({
      orderNumber: generateOrderNumber(),
      user: session.user.id,
      items: data.items.map((item) => ({
        product: item.productId,
        name: item.name,
        image: item.image,
        quantity: item.quantity,
        size: item.size,
        color: item.color,
        fabric: item.fabric,
        price: item.price,
        currency: item.currency || currency,
      })),
      shippingAddress: data.shippingAddress,
      subtotal,
      shippingCost,
      discount,
      tax,
      total,
      currency,
      couponCode: data.couponCode,
      paymentMethod: data.paymentMethod,
      paymentStatus: "pending",
      status: data.paymentMethod === "cod" ? "confirmed" : "pending",
      ...(payingWithPayPal ? { paypalAmount: paypalUsdAmount(total, currency) } : {}),
    });

    const approvalUrl = payingWithPayPal
      ? await createPayPalOrder(order, process.env.NEXTAUTH_URL || request.nextUrl.origin).catch(async (error) => {
          await failPayPalPayment(order);
          throw error;
        })
      : undefined;

    if (paypalCouponFilter) {
      const claimed = await Coupon.updateOne(paypalCouponFilter, { $inc: { usedCount: 1 } });
      if (!claimed.modifiedCount) {
        await Order.updateOne({ _id: order._id, paymentStatus: "pending" }, { status: "cancelled" });
        return NextResponse.json({ error: "This coupon is no longer available." }, { status: 409 });
      }
    }

    if (data.paymentMethod === "cod") {
      const user = await User.findById(session.user.id).select("email");
      const userEmail = user?.email;
      sendOrderEmailFromOrder(order.toObject(), userEmail).catch(console.error);
      sendOrderConfirmedSMS(data.shippingAddress.phone, order.orderNumber).catch(console.error);
    }

    return NextResponse.json(
      {
        message: "Order placed successfully",
        approvalUrl,
        order: {
          id: order._id,
          orderNumber: order.orderNumber,
          total: order.total,
          paymentMethod: order.paymentMethod,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.errors[0].message }, { status: 400 });
    }
    console.error("Order creation error:", error);
    return NextResponse.json({ error: "Failed to place order" }, { status: 500 });
  }
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const orders = await Order.find({ user: session.user.id })
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json({ orders });
  } catch (error) {
    console.error("Orders fetch error:", error);
    return NextResponse.json({ error: "Failed to fetch orders" }, { status: 500 });
  }
}
