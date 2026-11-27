"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { signIn, useSession } from "next-auth/react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { useCartStore } from "@/store/cartStore";

export default function PayPalReturnPage() {
  const { status } = useSession();
  const clearCart = useCartStore((state) => state.clearCart);
  const hasHydrated = useCartStore((state) => state.hasHydrated);
  const started = useRef(false);
  const [orderNumber, setOrderNumber] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const confirm = useCallback(async () => {
    const token = new URLSearchParams(window.location.search).get("token");
    if (!token) {
      setError("The PayPal order ID is missing.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/payments/paypal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Could not confirm your PayPal payment.");
        return;
      }
      setOrderNumber(result.orderNumber);
      if (sessionStorage.getItem("paypal-checkout-order") === result.orderNumber) {
        sessionStorage.removeItem("paypal-checkout-order");
        clearCart();
      }
    } catch {
      setError("Could not confirm your PayPal payment. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [clearCart]);

  useEffect(() => {
    if (status === "authenticated" && hasHydrated && !started.current) {
      started.current = true;
      void confirm();
    }
  }, [status, hasHydrated, confirm]);

  return (
    <main className="container-app max-w-lg py-20 text-center">
      <h1 className="mb-4 text-3xl font-display font-bold">
        {orderNumber ? "Order Placed!" : "PayPal Payment"}
      </h1>
      {orderNumber ? (
        <>
          <p className="mb-6">Order {orderNumber} has been paid.</p>
          <Link className="underline" href="/account/orders">View Orders</Link>
        </>
      ) : status === "unauthenticated" ? (
        <Button onClick={() => signIn(undefined, { callbackUrl: window.location.href })}>
          Sign in to confirm payment
        </Button>
      ) : error ? (
        <>
          <p role="alert" className="mb-4 text-red-600">{error}</p>
          <Button isLoading={loading} onClick={confirm}>Retry Confirmation</Button>
          <Link className="ml-4 underline" href="/account/orders">View Orders</Link>
        </>
      ) : (
        <p role="status">Confirming your PayPal payment…</p>
      )}
    </main>
  );
}
