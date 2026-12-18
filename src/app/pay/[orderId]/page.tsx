'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { CheckCircle2, Clock, ShieldCheck, Smartphone, XCircle } from 'lucide-react';

interface CheckoutOrder {
  orderId: string;
  amount: number;
  currency: string;
  status: 'PENDING' | 'PAID' | 'EXPIRED' | 'FAILED';
  upiDeepLink?: string;
  qrDataUrl?: string | null;
  utr?: string | null;
  expiresAt: string;
  businessName: string;
  returnUrl?: string | null;
}

export default function HostedCheckoutPage() {
  const params = useParams<{ orderId: string }>();
  const orderId = params.orderId;

  const [order, setOrder] = useState<CheckoutOrder | null>(null);
  const [error, setError] = useState('');
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  useEffect(() => {
    let active = true;

    async function fetchOrder() {
      try {
        const res = await fetch(`/api/orders/${orderId}`);
        const data = await res.json();
        if (!res.ok) {
          if (active) setError(data.error ?? 'Order not found');
          return;
        }
        if (active) {
          setOrder(data.order);
          const diff = Math.max(
            0,
            Math.floor((new Date(data.order.expiresAt).getTime() - Date.now()) / 1000)
          );
          setSecondsLeft(diff);
        }
      } catch {
        if (active) setError('Failed to load checkout');
      }
    }

    fetchOrder();
    const poll = setInterval(fetchOrder, 3000);
    return () => {
      active = false;
      clearInterval(poll);
    };
  }, [orderId]);

  useEffect(() => {
    if (!order || order.status !== 'PENDING') return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [order]);

  useEffect(() => {
    if (!order || order.status !== 'FAILED') return;
    const t = setTimeout(() => {
      if (order.returnUrl) {
        window.location.href = `${order.returnUrl}${order.returnUrl.includes('?') ? '&' : '?'}brozpe_status=failed&orderId=${order.orderId}`;
      } else {
        window.history.back();
      }
    }, 5000);
    return () => clearTimeout(t);
  }, [order]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <XCircle className="mx-auto h-12 w-12 text-rose-500" />
          <h1 className="mt-4 text-lg font-bold text-slate-900">Checkout Error</h1>
          <p className="mt-1 text-sm text-slate-500">{error}</p>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 text-sm text-slate-500">
        Loading BrozPe Checkout...
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-neutral-100 p-4">
      <div className="animate-enter grid w-full max-w-3xl overflow-hidden rounded-xl border-2 border-neutral-900 bg-white md:grid-cols-5">
        {/* Left Black Summary Panel */}
        <div className="flex flex-col justify-between bg-neutral-950 p-6 text-white md:col-span-2">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-600 text-white">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">Paying to</p>
                <h1 className="text-base font-bold">{order.businessName}</h1>
              </div>
            </div>

            <div className="mt-8">
              <p className="text-xs text-slate-400">Amount Payable</p>
              <p className="mt-1 text-3xl font-bold tracking-tight">₹{order.amount.toFixed(2)}</p>
            </div>

            <div className="mt-6 space-y-2 border-t border-slate-800 pt-4 text-xs text-slate-400">
              <div className="flex justify-between">
                <span>Order ID</span>
                <span className="font-mono text-slate-200">{order.orderId}</span>
              </div>
              <div className="flex justify-between">
                <span>Currency</span>
                <span className="text-slate-200">{order.currency}</span>
              </div>
            </div>
          </div>

          {order.status === 'PENDING' && (
            <div className="mt-8 inline-flex items-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-xs font-medium text-orange-400">
              <Clock className="h-4 w-4" />
              Expires in {mins}:{secs}
            </div>
          )}
        </div>

        {/* Right White Payment Panel */}
        <div className="flex flex-col items-center justify-center p-8 text-center md:col-span-3">
          {order.status === 'PAID' ? (
            <div className="py-6">
              <CheckCircle2 className="mx-auto h-16 w-16 text-emerald-500" />
              <h2 className="mt-4 text-xl font-bold text-slate-900">Payment Successful!</h2>
              <p className="mt-1 text-sm text-slate-500">Order {order.orderId} is confirmed.</p>
              {order.utr && (
                <p className="mt-3 inline-block rounded-lg bg-slate-100 px-3 py-1.5 font-mono text-xs text-slate-700">
                  UTR: {order.utr}
                </p>
              )}
            </div>
          ) : order.status === 'EXPIRED' || order.status === 'FAILED' ? (
            <div className="py-6">
              <XCircle className="mx-auto h-16 w-16 text-rose-500" />
              <h2 className="mt-4 text-xl font-bold text-slate-900">
                {order.status === 'FAILED' ? 'Payment Failed' : 'Payment Expired'}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {order.status === 'FAILED'
                  ? 'This payment was declined or rejected. Redirecting back in 5 seconds...'
                  : 'This QR code has expired. Please create a new order.'}
              </p>
            </div>
          ) : (
            <>
              <h2 className="text-base font-bold text-slate-900">Scan &amp; Pay with any UPI App</h2>
              <p className="mt-1 text-xs text-slate-500">GPay • PhonePe • Paytm • BHIM</p>

              {order.qrDataUrl && (
                <div className="mt-5 rounded-2xl border-2 border-orange-100 bg-white p-3 shadow-sm">
                  <img
                    src={order.qrDataUrl}
                    alt="Scan to Pay via UPI"
                    className="h-52 w-52 rounded-lg"
                  />
                </div>
              )}

              {order.upiDeepLink && (
                <a
                  href={order.upiDeepLink}
                  className="mt-5 inline-flex w-full max-w-xs items-center justify-center gap-2 rounded-lg bg-orange-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-neutral-900"
                >
                  <Smartphone className="h-4 w-4" />
                  Pay via UPI App
                </a>
              )}

              <p className="mt-4 text-[11px] text-slate-400">
                Secured by <strong className="text-orange-700">BrozPe</strong> • Auto-verifying payment
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
