"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatPrice } from "@/lib/utils";
import type { Order } from "@/types";

const PAYMENT_RESULTS: Record<string, { label: string; className: string }> = {
  paid: { label: "Successful", className: "bg-green-100 text-green-800" },
  failed: { label: "Failed", className: "bg-red-100 text-red-800" },
  pending: { label: "Pending", className: "bg-amber-100 text-amber-900" },
  refunded: { label: "Refunded", className: "bg-gray-100 text-gray-700" },
};

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [checkingOrder, setCheckingOrder] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const visibleOrders = statusFilter ? orders.filter((order) => order.paymentStatus === statusFilter) : orders;

  useEffect(() => {
    const params = statusFilter ? `?paymentStatus=${statusFilter}` : "";
    fetch(`/api/admin/orders${params}`)
      .then((res) => res.json())
      .then((data) => setOrders(data.orders || []))
      .finally(() => setLoading(false));
  }, [statusFilter]);

  async function checkPayPal(id: string) {
    setCheckingOrder(id);
    setMessage("");
    try {
      const response = await fetch(`/api/admin/orders/${id}`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "PayPal check failed.");
      setOrders((current) => current.map((order) => order._id === id
        ? { ...order, paymentStatus: data.paymentStatus }
        : order));
      const label = PAYMENT_RESULTS[data.paymentStatus]?.label ?? "Unknown";
      setMessage(data.paypalStatus ? `Payment: ${label}. PayPal order: ${data.paypalStatus}.` : `Payment: ${label}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "PayPal check failed.");
    } finally {
      setCheckingOrder(null);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Orders</h1>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-4 py-2 border border-gray-200 rounded-lg text-sm bg-white"
        >
          <option value="">All Statuses</option>
          {Object.entries(PAYMENT_RESULTS).map(([value, { label }]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>
      {message && <p role="status" className="mb-4 text-sm text-gray-700">{message}</p>}

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {loading ? (
          <p className="p-8 text-center text-gray-500">Loading...</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-100 bg-gray-50">
                <th className="p-4 font-medium">Order #</th>
                <th className="p-4 font-medium">Customer</th>
                <th className="p-4 font-medium">Items</th>
                <th className="p-4 font-medium">Total</th>
                <th className="p-4 font-medium">Status</th>
                <th className="p-4 font-medium">Date</th>
              </tr>
            </thead>
            <tbody>
              {visibleOrders.map((order) => {
                const result = PAYMENT_RESULTS[order.paymentStatus] ?? PAYMENT_RESULTS.pending;
                return (
                  <tr key={order._id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="p-4">
                      <Link href={`/admin/orders/${order._id}`} className="text-brand-600 font-medium hover:underline">
                        {order.orderNumber}
                      </Link>
                    </td>
                    <td className="p-4">{order.shippingAddress.fullName}</td>
                    <td className="p-4">{order.items.length}</td>
                    <td className="p-4 font-medium">{formatPrice(order.total, order.currency)}</td>
                    <td className="p-4">
                      <span className={`px-2 py-1 text-xs font-semibold rounded-full ${result.className}`}>
                        {result.label}
                      </span>
                      {order.paymentMethod === "paypal" && ["pending", "failed"].includes(order.paymentStatus) && (
                        <button
                          type="button"
                          disabled={checkingOrder !== null}
                          onClick={() => checkPayPal(order._id)}
                          className="ml-2 text-xs text-brand-600 hover:underline disabled:opacity-50"
                        >
                          {checkingOrder === order._id ? "Checking..." : "Check PayPal"}
                        </button>
                      )}
                    </td>
                    <td className="p-4 text-gray-500">
                      {new Date(order.createdAt).toLocaleDateString("en-IN")}
                    </td>
                  </tr>
                );
              })}
              {visibleOrders.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-gray-500">No orders found</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
