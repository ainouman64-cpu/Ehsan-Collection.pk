import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, CreditCard, MessageCircle, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { buildWhatsAppUrl, formatPKR } from '../lib/format';
import type { Order, PaymentMethod } from '../types';

const FALLBACK_CITIES = ['Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar', 'Quetta', 'Sialkot'];

export function CheckoutPage() {
  const {
    cart,
    orderNote,
    setOrderNote,
    cartSubtotal,
    cartDiscountTotal,
    cartNetSubtotal,
    clearCart,
    customerUser,
    refreshStorefront,
    refreshCustomerSession,
    settings,
    navigate,
    showToast,
  } = useStore();

  const defaultAddr = customerUser?.addresses.find((a) => a.isDefault) || customerUser?.addresses[0];

  const [fullName, setFullName] = useState(defaultAddr?.fullName || customerUser?.name || '');
  const [phone, setPhone] = useState(defaultAddr?.phone || customerUser?.phone || '');
  const [email, setEmail] = useState(customerUser?.email || '');
  const [city, setCity] = useState(defaultAddr?.city || 'Lahore');
  const [address, setAddress] = useState(defaultAddr?.address || '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [paymentNote, setPaymentNote] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountAmount: number; description: string } | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const clientOrderKeyRef = useRef<string>(
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `ordkey-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );

  useEffect(() => {
    clientOrderKeyRef.current =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `ordkey-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }, [cart]);

  useEffect(() => {
    if (customerUser) {
      if (!fullName) setFullName(defaultAddr?.fullName || customerUser.name);
      if (!phone) setPhone(defaultAddr?.phone || customerUser.phone);
      if (!email) setEmail(customerUser.email);
      if (!address && defaultAddr?.address) setAddress(defaultAddr.address);
    }
  }, [customerUser, defaultAddr, fullName, phone, email, address]);

  const codEnabled = settings?.shippingConfig?.codEnabled !== false;
  const manualOptions = (settings?.manualPaymentOptions || []).filter((opt) => opt.enabled);
  const deliveryCities =
    settings?.shippingConfig?.deliveryLocations && settings.shippingConfig.deliveryLocations.length > 0
      ? settings.shippingConfig.deliveryLocations
      : FALLBACK_CITIES;
  const selectedManual = manualOptions.find((m) => m.method === paymentMethod);

  useEffect(() => {
    if (!codEnabled && paymentMethod === 'COD' && manualOptions.length > 0) {
      setPaymentMethod(manualOptions[0].method);
    }
  }, [codEnabled, paymentMethod, manualOptions]);

  const couponDiscount = appliedCoupon ? appliedCoupon.discountAmount : 0;
  const netAfterCoupon = Math.max(0, cartNetSubtotal - couponDiscount);
  const effectiveDeliveryFee =
    cart.length === 0
      ? 0
      : netAfterCoupon >= (settings?.freeDeliveryThreshold ?? 5000)
        ? 0
        : (settings?.deliveryCharges ?? 350);
  const finalTotalPayable = netAfterCoupon + effectiveDeliveryFee;

  const handleApplyCoupon = async () => {
    if (!couponInput.trim() || cart.length === 0) return;
    setValidatingCoupon(true);
    try {
      const res = await apiRequest<{
        valid: boolean;
        code: string;
        discountAmount: number;
        description: string;
      }>('/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({
          code: couponInput.trim(),
          items: cart.map((i) => ({
            productId: i.productId,
            size: i.size,
            color: i.color,
            quantity: i.quantity,
          })),
        }),
      });
      setAppliedCoupon({
        code: res.code,
        discountAmount: res.discountAmount,
        description: res.description,
      });
      showToast(`Promo ${res.code} applied (-${formatPKR(res.discountAmount)}).`);
    } catch (err: unknown) {
      setAppliedCoupon(null);
      showToast((err as Error).message || 'Invalid promo code.', 'error');
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;

    setSubmitting(true);
    try {
      const res = await apiRequest<{ order: Order }>('/api/orders', {
        method: 'POST',
        authMode: customerUser ? 'customer' : 'none',
        body: JSON.stringify({
          customerName: fullName,
          customerPhone: phone,
          customerEmail: email,
          city,
          deliveryAddress: address,
          paymentMethod,
          paymentNote,
          orderNote,
          couponCode: appliedCoupon?.code || '',
          clientOrderKey: clientOrderKeyRef.current,
          items: cart.map((item) => ({
            productId: item.productId,
            size: item.size,
            color: item.color,
            quantity: item.quantity,
          })),
        }),
      });

      setConfirmedOrder(res.order);
      clearCart();
      await Promise.all([refreshStorefront(), refreshCustomerSession()]);
      showToast(`Order ${res.order.orderNumber} confirmed!`);
    } catch (err: unknown) {
      showToast((err as Error).message || 'Could not place order.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    const whatsappPhone = settings?.whatsappNumber || '+923331596574';
    const orderSummaryMsg = `Assalam-o-Alaikum EHSAN COLLECTION, I just placed an order:\n• Order Number: ${confirmedOrder.orderNumber}\n• Name: ${confirmedOrder.customerName}\n• City: ${confirmedOrder.city}\n• Total: ${formatPKR(confirmedOrder.totalAmount)}\n• Payment: ${confirmedOrder.paymentMethod}${confirmedOrder.orderNote ? `\n• Note: ${confirmedOrder.orderNote}` : ''}\nPlease confirm dispatch details.`;

    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-[#35180F]/15 p-8 sm:p-12 space-y-6">
          <div className="flex items-center gap-3 text-[#650B19]">
            <CheckCircle2 className="w-8 h-8 shrink-0" />
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-[#C99A35] font-semibold">
                Order Confirmed
              </p>
              <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#35180F]">
                Thank You, {confirmedOrder.customerName}
              </h1>
            </div>
          </div>

          <div className="p-5 bg-[#FFF5E4] border border-[#35180F]/10 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div>
              <span className="text-xs text-[#35180F]/60 block">Order Number</span>
              <span className="font-mono font-semibold text-[#650B19]">{confirmedOrder.orderNumber}</span>
            </div>
            <div>
              <span className="text-xs text-[#35180F]/60 block">Payment Method</span>
              <span className="font-medium text-[#35180F]">{confirmedOrder.paymentMethod.replace(/_/g, ' ')}</span>
            </div>
            <div>
              <span className="text-xs text-[#35180F]/60 block">Total Payable</span>
              <span className="font-semibold text-[#650B19] tabular-nums">{formatPKR(confirmedOrder.totalAmount)}</span>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="font-serif text-xl font-semibold text-[#35180F]">Order Receipt</h2>
            <div className="divide-y divide-[#35180F]/10 border-y border-[#35180F]/10">
              {confirmedOrder.items.map((item, idx) => (
                <div key={idx} className="py-3 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-medium text-[#35180F]">{item.name}</p>
                    <p className="text-xs text-[#35180F]/60">
                      {item.size} · {item.color} · Qty {item.quantity}
                    </p>
                  </div>
                  <span className="font-medium tabular-nums">
                    {formatPKR(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>
            <div className="text-sm space-y-1 pt-2">
              <div className="flex justify-between text-[#35180F]/70">
                <span>Delivery Address</span>
                <span className="text-right">{confirmedOrder.deliveryAddress}, {confirmedOrder.city}</span>
              </div>
              {confirmedOrder.orderNote && (
                <div className="flex justify-between text-[#35180F]/70">
                  <span>Order Note</span>
                  <span className="text-right">{confirmedOrder.orderNote}</span>
                </div>
              )}
              <div className="flex justify-between text-[#35180F]/70">
                <span>Delivery Charges</span>
                <span className="tabular-nums">
                  {confirmedOrder.deliveryCharges === 0 ? 'Complimentary' : formatPKR(confirmedOrder.deliveryCharges)}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-[#35180F] pt-2 border-t border-[#35180F]/10">
                <span>Final Total</span>
                <span className="text-[#650B19] tabular-nums">{formatPKR(confirmedOrder.totalAmount)}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <a
              href={buildWhatsAppUrl(whatsappPhone, orderSummaryMsg)}
              target="_blank"
              rel="noopener noreferrer"
              className="px-6 py-3 bg-[#650B19] hover:bg-[#4A0712] text-white text-xs font-semibold tracking-wider inline-flex items-center gap-2"
            >
              <MessageCircle className="w-4 h-4 text-[#C99A35]" />
              SHARE ORDER ON WHATSAPP
            </a>
            <button
              type="button"
              onClick={() => navigate(`/track-order?order=${encodeURIComponent(confirmedOrder.orderNumber)}`)}
              className="px-6 py-3 border border-[#650B19] text-[#650B19] text-xs font-semibold tracking-wider hover:bg-[#650B19] hover:text-white transition-colors"
            >
              TRACK ORDER STATUS
            </button>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="px-6 py-3 border border-[#35180F]/20 text-[#35180F] text-xs font-semibold tracking-wider hover:border-[#650B19]"
            >
              CONTINUE SHOPPING
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="font-serif text-3xl font-semibold text-[#35180F]">
          Your Bag is Empty
        </h1>
        <p className="text-sm text-[#35180F]/65">
          Select garments from our Men&apos;s or Women&apos;s collections before proceeding to checkout.
        </p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-7 py-3 bg-[#650B19] hover:bg-[#4A0712] text-white text-xs font-semibold tracking-wider"
        >
          BROWSE COLLECTION
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 lg:py-16">
      <div className="mb-8">
        <p className="text-xs tracking-[0.2em] text-[#650B19] uppercase font-medium">
          Secure Checkout
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#35180F] mt-1">
          Delivery &amp; Payment Details
        </h1>
        {!customerUser && (
          <p className="text-xs text-[#35180F]/65 mt-2">
            Checking out as Guest.{' '}
            <button
              type="button"
              onClick={() => navigate('/account')}
              className="text-[#650B19] font-medium underline underline-offset-4"
            >
              Sign in
            </button>{' '}
            to auto-fill saved addresses and track orders in your account.
          </p>
        )}
      </div>

      <form onSubmit={handleSubmitOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left: Customer & Payment Form */}
        <div className="lg:col-span-7 space-y-8">
          <section className="p-6 sm:p-8 bg-white border border-[#35180F]/12 space-y-5">
            <h2 className="font-serif text-2xl font-semibold text-[#35180F]">
              01. Recipient Information
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#35180F]/75 mb-1.5">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Usman Ali"
                  className="w-full border border-[#35180F]/20 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#650B19]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#35180F]/75 mb-1.5">
                  Phone / WhatsApp Number *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+92 300 1234567"
                  className="w-full border border-[#35180F]/20 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#650B19]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#35180F]/75 mb-1.5">
                  Email Address (Optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full border border-[#35180F]/20 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#650B19]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#35180F]/75 mb-1.5">
                  City *
                </label>
                <input
                  type="text"
                  required
                  list="pakistan-cities"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Lahore"
                  className="w-full border border-[#35180F]/20 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#650B19]"
                />
                <datalist id="pakistan-cities">
                  {deliveryCities.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#35180F]/75 mb-1.5">
                Complete Delivery Address *
              </label>
              <textarea
                required
                rows={3}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House / Flat No., Street, Sector / Block, Nearest Landmark"
                className="w-full border border-[#35180F]/20 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#650B19]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#35180F]/75 mb-1.5">
                Order / Tailoring Note (Optional)
              </label>
              <textarea
                rows={2}
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                placeholder="Custom measurements, gift wrapping, or courier timing note..."
                className="w-full border border-[#35180F]/20 px-3.5 py-2 text-sm focus:outline-none focus:border-[#650B19]"
              />
            </div>
          </section>

          <section className="p-6 sm:p-8 bg-white border border-[#35180F]/12 space-y-5">
            <h2 className="font-serif text-2xl font-semibold text-[#35180F]">
              02. Payment Method
            </h2>

            <div className="space-y-3">
              {codEnabled && (
                <label
                  className={`flex items-start gap-3 p-4 border cursor-pointer transition-colors ${
                    paymentMethod === 'COD'
                      ? 'border-[#650B19] bg-[#650B19]/5'
                      : 'border-[#35180F]/15 hover:border-[#650B19]/50'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === 'COD'}
                    onChange={() => setPaymentMethod('COD')}
                    className="mt-1 accent-[#650B19]"
                  />
                  <div>
                    <span className="text-sm font-semibold text-[#35180F] block">
                      Cash on Delivery (COD)
                    </span>
                    <span className="text-xs text-[#35180F]/65">
                      Pay in cash upon parcel arrival across enabled Pakistan delivery cities.
                    </span>
                  </div>
                </label>
              )}

              {manualOptions.map((opt) => (
                <label
                  key={opt.id}
                  className={`flex items-start gap-3 p-4 border cursor-pointer transition-colors ${
                    paymentMethod === opt.method
                      ? 'border-[#650B19] bg-[#650B19]/5'
                      : 'border-[#35180F]/15 hover:border-[#650B19]/50'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === opt.method}
                    onChange={() => setPaymentMethod(opt.method)}
                    className="mt-1 accent-[#650B19]"
                  />
                  <div className="flex-1">
                    <span className="text-sm font-semibold text-[#35180F] flex items-center gap-2">
                      {opt.method === 'CARD' && <CreditCard className="w-4 h-4 text-[#650B19]" />}
                      {opt.name}
                    </span>
                    <span className="text-xs text-[#35180F]/65 block">
                      {opt.bankName} · Title: {opt.accountTitle}
                    </span>
                  </div>
                </label>
              ))}
            </div>

            {selectedManual && (
              <div className="p-4 bg-[#FFF5E4] border border-[#C99A35]/45 space-y-3 text-xs">
                <div className="space-y-1">
                  <p className="font-semibold text-[#650B19]">{selectedManual.name} Details</p>
                  <p>Account Title: <strong>{selectedManual.accountTitle}</strong></p>
                  <p>Reference / IBAN: <strong className="font-mono">{selectedManual.accountNumber}</strong></p>
                  <p className="text-[#35180F]/70">{selectedManual.instructions}</p>
                </div>
                <div>
                  <label className="block font-medium text-[#35180F]/80 mb-1">
                    Transaction Reference / Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={paymentNote}
                    onChange={(e) => setPaymentNote(e.target.value)}
                    placeholder="Enter IBFT / TID reference or card inquiry note"
                    className="w-full bg-white border border-[#35180F]/20 px-3 py-2 text-xs"
                  />
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right: Order Summary */}
        <aside className="lg:col-span-5 bg-white border border-[#35180F]/12 p-6 sm:p-8 space-y-6 lg:sticky lg:top-28">
          <h2 className="font-serif text-2xl font-semibold text-[#35180F]">
            Order Summary
          </h2>

          <div className="space-y-4 max-h-80 overflow-y-auto pr-1">
            {cart.map((item) => (
              <div
                key={`${item.productId}-${item.size}-${item.color}`}
                className="flex gap-3.5 text-sm"
              >
                <div className="w-16 aspect-[3/4] bg-[#FFF5E4] border border-[#35180F]/10 shrink-0 overflow-hidden">
                  {item.image && (
                    <img
                      src={item.image}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-[#35180F] line-clamp-1">{item.name}</p>
                  <p className="text-xs text-[#35180F]/60 mt-0.5">
                    {item.size} · {item.color} · Qty {item.quantity}
                  </p>
                  <p className="text-xs font-semibold text-[#650B19] mt-1 tabular-nums">
                    {formatPKR(item.price * item.quantity)}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Promo / Coupon Code */}
          <div className="pt-4 border-t border-[#35180F]/10 space-y-2">
            <label className="block text-xs font-medium text-[#35180F]/75">
              Promo / Coupon Code
            </label>
            {appliedCoupon ? (
              <div className="flex items-center justify-between px-3 py-2 bg-[#FFF5E4] border border-[#C99A35]/45 text-xs">
                <div>
                  <span className="font-mono font-semibold text-[#650B19]">{appliedCoupon.code}</span>
                  <span className="text-[#35180F]/70 ml-2">
                    (−{formatPKR(appliedCoupon.discountAmount)})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAppliedCoupon(null);
                    setCouponInput('');
                  }}
                  className="text-red-700 font-medium hover:underline"
                >
                  Remove
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Enter code (e.g. EHSAN10)"
                  className="flex-1 border border-[#35180F]/20 px-3 py-2 text-xs font-mono uppercase focus:outline-none focus:border-[#650B19]"
                />
                <button
                  type="button"
                  disabled={validatingCoupon || !couponInput.trim()}
                  onClick={handleApplyCoupon}
                  className="px-4 py-2 bg-[#35180F] hover:bg-[#650B19] text-[#F8E8C8] text-xs font-semibold tracking-wider disabled:opacity-50"
                >
                  {validatingCoupon ? '...' : 'APPLY'}
                </button>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[#35180F]/10 space-y-2 text-sm">
            <div className="flex justify-between text-[#35180F]/75">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatPKR(cartSubtotal)}</span>
            </div>
            {cartDiscountTotal > 0 && (
              <div className="flex justify-between text-[#650B19]">
                <span>Product Savings</span>
                <span className="tabular-nums">− {formatPKR(cartDiscountTotal)}</span>
              </div>
            )}
            {couponDiscount > 0 && (
              <div className="flex justify-between text-[#650B19]">
                <span>Coupon ({appliedCoupon?.code})</span>
                <span className="tabular-nums">− {formatPKR(couponDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#35180F]/75">
              <span>Delivery Charges</span>
              <span className="tabular-nums">
                {effectiveDeliveryFee === 0 ? 'Complimentary' : formatPKR(effectiveDeliveryFee)}
              </span>
            </div>
            <div className="flex justify-between pt-3 border-t border-[#35180F]/10 text-lg font-semibold text-[#35180F]">
              <span>Final Total</span>
              <span className="text-[#650B19] tabular-nums">{formatPKR(finalTotalPayable)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-4 bg-[#650B19] hover:bg-[#4A0712] text-white text-xs font-semibold tracking-[0.16em] transition-colors disabled:opacity-60"
          >
            {submitting ? 'CONFIRMING ORDER...' : 'PLACE ORDER'}
          </button>

          <p className="text-[11px] text-[#35180F]/60 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#650B19] shrink-0" />
            Real-time stock verified · Quality, Beauty &amp; Trust guaranteed.
          </p>
        </aside>
      </form>
    </div>
  );
}
