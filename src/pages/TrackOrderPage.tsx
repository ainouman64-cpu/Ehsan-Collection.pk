import React, { useEffect, useState } from 'react';
import { Check, MessageCircle, PackageSearch, Truck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { buildWhatsAppUrl, formatPKR, formatShortDate } from '../lib/format';
import type { OrderItem, OrderStatus, PaymentMethod } from '../types';

interface TrackedOrder {
  orderNumber: string;
  customerName: string;
  city: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  trackingNumber?: string;
  orderNote?: string;
  items: OrderItem[];
  subtotal: number;
  discountTotal: number;
  deliveryCharges: number;
  totalAmount: number;
  createdAt: string;
  updatedAt: string;
}

const PIPELINE_STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'PENDING', label: 'Order Placed' },
  { key: 'CONFIRMED', label: 'Confirmed' },
  { key: 'PROCESSING', label: 'Atelier Prep' },
  { key: 'SHIPPED', label: 'Dispatched' },
  { key: 'DELIVERED', label: 'Delivered' },
];

export function TrackOrderPage() {
  const { route, settings, navigate } = useStore();
  const params = new URLSearchParams(route.split('?')[1] || '');
  const initialOrderNo = params.get('order') || '';

  const [orderNumber, setOrderNumber] = useState(initialOrderNo);
  const [contact, setContact] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<TrackedOrder | null>(null);

  useEffect(() => {
    const o = new URLSearchParams(route.split('?')[1] || '').get('order');
    if (o) setOrderNumber(o);
  }, [route]);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ order: TrackedOrder }>('/api/orders/track', {
        method: 'POST',
        body: JSON.stringify({ orderNumber, contact }),
      });
      setResult(res.order);
    } catch (err: unknown) {
      setError((err as Error).message || 'Could not locate order.');
    } finally {
      setLoading(false);
    }
  };

  const whatsappNumber = settings?.whatsappNumber || '+923331596574';
  const currentStepIdx = result
    ? PIPELINE_STEPS.findIndex((s) => s.key === result.status)
    : -1;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-10 py-12 lg:py-20 space-y-10">
      <div className="text-center space-y-3">
        <p className="text-xs tracking-[0.22em] text-[#650B19] uppercase font-medium">
          Client Dispatch Status
        </p>
        <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-[#35180F]">
          Track Your Order
        </h1>
        <p className="text-sm text-[#35180F]/70 max-w-xl mx-auto">
          Enter your EHSAN COLLECTION order number along with the phone number or email address used during checkout.
        </p>
      </div>

      <form
        onSubmit={handleTrack}
        className="bg-white border border-[#35180F]/12 p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-12 gap-4 items-end"
      >
        <div className="sm:col-span-5">
          <label className="block text-xs font-medium text-[#35180F]/75 mb-1.5">
            Order Number *
          </label>
          <input
            type="text"
            required
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            placeholder="e.g. EC-2026-1001"
            className="w-full bg-[#FFF5E4] border border-[#35180F]/18 px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:border-[#650B19]"
          />
        </div>
        <div className="sm:col-span-5">
          <label className="block text-xs font-medium text-[#35180F]/75 mb-1.5">
            Phone Number or Email *
          </label>
          <input
            type="text"
            required
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder="e.g. +92 300 4128910 or email"
            className="w-full bg-[#FFF5E4] border border-[#35180F]/18 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#650B19]"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-[#650B19] hover:bg-[#4A0712] text-white text-xs font-semibold tracking-wider transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
          >
            <PackageSearch className="w-4 h-4" />
            {loading ? 'CHECKING' : 'TRACK'}
          </button>
        </div>
      </form>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-xs text-red-800 text-center">
          {error}
        </div>
      )}

      {result && (
        <div className="bg-white border border-[#35180F]/12 p-6 sm:p-10 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#35180F]/10">
            <div>
              <p className="font-mono text-xs font-semibold text-[#650B19]">
                {result.orderNumber}
              </p>
              <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#35180F] mt-0.5">
                Recipient: {result.customerName}
              </h2>
              <p className="text-xs text-[#35180F]/65 mt-1">
                Destination: {result.city} · Placed {formatShortDate(result.createdAt)}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <span className="text-xs text-[#35180F]/60 block">Current Status</span>
              <span className="text-sm font-semibold text-[#650B19] tracking-wider">
                {result.status}
              </span>
              {result.trackingNumber && (
                <p className="text-xs font-mono text-[#C99A35] mt-1">
                  Tracking ID: {result.trackingNumber}
                </p>
              )}
            </div>
          </div>

          {/* Dispatch Pipeline Stepper */}
          {result.status === 'CANCELLED' ? (
            <div className="p-4 bg-red-50 border border-red-200 text-sm text-red-900">
              This order has been marked as <strong>CANCELLED</strong>. Please contact our concierge on WhatsApp if you require assistance.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {PIPELINE_STEPS.map((step, idx) => {
                const completed = currentStepIdx >= idx;
                const current = currentStepIdx === idx;
                return (
                  <div
                    key={step.key}
                    className={`p-3.5 border transition-colors ${
                      current
                        ? 'border-[#650B19] bg-[#650B19]/5'
                        : completed
                          ? 'border-[#650B19]/40 bg-[#FFF5E4]'
                          : 'border-[#35180F]/12 bg-white opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] font-mono text-[#35180F]/55">0{idx + 1}</span>
                      {completed && <Check className="w-4 h-4 text-[#650B19]" />}
                    </div>
                    <p className="text-xs font-semibold text-[#35180F]">{step.label}</p>
                  </div>
                );
              })}
            </div>
          )}

          {result.orderNote && (
            <div className="p-4 bg-[#FFF5E4] border border-[#35180F]/10 text-xs text-[#35180F]/80">
              <strong className="text-[#650B19] block mb-0.5">Tailoring / Delivery Note</strong>
              {result.orderNote}
            </div>
          )}

          {/* Itemized Summary */}
          <div className="space-y-3">
            <h3 className="font-serif text-xl font-semibold text-[#35180F]">Order Summary</h3>
            <div className="divide-y divide-[#35180F]/10 border-y border-[#35180F]/10">
              {result.items.map((item, idx) => (
                <div key={idx} className="py-3 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-medium text-[#35180F]">{item.name}</p>
                    <p className="text-xs text-[#35180F]/60">
                      {item.size} · {item.color} · Qty {item.quantity}
                    </p>
                  </div>
                  <span className="font-semibold tabular-nums text-[#650B19]">
                    {formatPKR(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>
            <div className="space-y-1 text-sm pt-2">
              <div className="flex justify-between text-[#35180F]/70">
                <span>Delivery Charges</span>
                <span className="tabular-nums">
                  {result.deliveryCharges === 0 ? 'Complimentary' : formatPKR(result.deliveryCharges)}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-base text-[#35180F] pt-2 border-t border-[#35180F]/10">
                <span>Order Total ({result.paymentMethod.replace('_', ' ')})</span>
                <span className="text-[#650B19] tabular-nums">{formatPKR(result.totalAmount)}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <a
              href={buildWhatsAppUrl(
                whatsappNumber,
                `Assalam-o-Alaikum EHSAN COLLECTION, I am checking on Order ${result.orderNumber} (Status: ${result.status}). Could you share the latest dispatch update?`,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-3 bg-[#650B19] hover:bg-[#4A0712] text-white text-xs font-semibold tracking-wider inline-flex items-center gap-2"
            >
              <MessageCircle className="w-4 h-4 text-[#C99A35]" />
              MESSAGE DISPATCH DESK ON WHATSAPP
            </a>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="px-5 py-3 border border-[#35180F]/20 text-xs font-semibold tracking-wider text-[#35180F] hover:border-[#650B19] inline-flex items-center gap-2"
            >
              <Truck className="w-4 h-4" />
              CONTINUE SHOPPING
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
