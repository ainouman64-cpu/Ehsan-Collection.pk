import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  MailOpen,
  MapPin,
  MessageCircle,
  Palette,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Star,
  Trash2,
  Truck,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest, setAdminToken } from '../../lib/api';
import { buildWhatsAppUrl, formatPKR, formatShortDate } from '../../lib/format';
import type {
  ContactMessage,
  FooterLinkItem,
  InquiryStatus,
  InventoryLog,
  ManualPaymentOption,
  Order,
  OrderStatus,
  PaymentStatus,
  ProductVariant,
  Review,
  ReviewStatus,
  StoreSettings,
} from '../../types';
import { CARD_CLS, downloadCsv, fileToDataUrl, INPUT_CLS, SUBCARD_CLS, TH_CLS } from './adminUtils';

const ORDER_STATUSES: OrderStatus[] = [
  'NEW',
  'PENDING',
  'CONFIRMED',
  'PROCESSING',
  'PACKED',
  'SHIPPED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
  'RETURNED',
  'REFUNDED',
];

const PAYMENT_STATUSES: PaymentStatus[] = ['UNPAID', 'PENDING_VERIFICATION', 'PAID', 'REFUNDED'];

function generateInvoiceHtml(ord: Order): string {
  const rows = ord.items
    .map(
      (item) => `
    <tr>
      <td style="padding:10px 8px;border-bottom:1px solid #EAE7E1;">
        <strong>${item.name}</strong><br/>
        <span style="font-size:12px;color:#555555;">SKU: ${item.sku} · Size: ${item.size} · Color: ${item.color}</span>
      </td>
      <td style="padding:10px 8px;border-bottom:1px solid #EAE7E1;text-align:center;">${item.quantity}</td>
      <td style="padding:10px 8px;border-bottom:1px solid #EAE7E1;text-align:right;">PKR ${item.price.toLocaleString()}</td>
      <td style="padding:10px 8px;border-bottom:1px solid #EAE7E1;text-align:right;"><strong>PKR ${(item.price * item.quantity).toLocaleString()}</strong></td>
    </tr>`,
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>Invoice ${ord.orderNumber} - EHSAN COLLECTION</title>
<style>
  body { font-family: Georgia, serif; background:#F8F5EF; color:#111111; margin:0; padding:32px; }
  .sheet { max-width:760px; margin:0 auto; background:#FFFFFF; border:1px solid #C69A43; padding:36px; }
  .brand { border-bottom:2px solid #111111; padding-bottom:16px; display:flex; justify-content:space-between; align-items:flex-end; }
  h1 { margin:0; color:#111111; letter-spacing:2px; font-size:26px; }
  .meta { display:grid; grid-template-columns:1fr 1fr; gap:16px; margin:22px 0; font-family:sans-serif; font-size:13px; background:#F8F5EF; border:1px solid #EAE7E1; padding:16px; }
  table { width:100%; border-collapse:collapse; font-family:sans-serif; font-size:13px; margin-top:12px; }
  th { text-align:left; background:#111111; color:#C69A43; padding:10px 8px; font-size:11px; text-transform:uppercase; letter-spacing:1px; }
  .totals { margin-top:20px; width:300px; margin-left:auto; font-family:sans-serif; font-size:13px; }
  .totals div { display:flex; justify-content:space-between; padding:5px 0; }
  .grand { border-top:2px solid #111111; margin-top:6px; padding-top:8px; font-size:16px; font-weight:bold; color:#111111; }
</style>
</head>
<body>
  <div class="sheet">
    <div class="brand">
      <div>
        <h1>EHSAN COLLECTION</h1>
        <div style="font-size:11px;letter-spacing:2px;color:#C69A43;margin-top:4px;">QUALITY, BEAUTY &amp; TRUST.</div>
      </div>
      <div style="text-align:right;font-family:monospace;font-size:13px;">
        <strong>INVOICE #${ord.orderNumber}</strong><br/>
        Date: ${ord.createdAt.slice(0, 10)}<br/>
        Status: ${ord.status}
      </div>
    </div>
    <div class="meta">
      <div>
        <strong>Billed / Shipped To:</strong><br/>
        ${ord.customerName}<br/>
        ${ord.deliveryAddress}, ${ord.city}<br/>
        Phone: ${ord.customerPhone}<br/>
        ${ord.customerEmail ? `Email: ${ord.customerEmail}` : ''}
      </div>
      <div>
        <strong>Payment &amp; Dispatch:</strong><br/>
        Method: ${ord.paymentMethod.replace(/_/g, ' ')}<br/>
        Payment Status: ${ord.paymentStatus || 'UNPAID'}<br/>
        ${ord.trackingNumber ? `Tracking ID: ${ord.trackingNumber}<br/>` : ''}
        ${ord.couponCode ? `Promo Code: ${ord.couponCode}` : ''}
      </div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Garment Description</th>
          <th style="text-align:center;">Qty</th>
          <th style="text-align:right;">Unit Price</th>
          <th style="text-align:right;">Line Total</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="totals">
      <div><span>Catalog Subtotal</span><span>PKR ${ord.subtotal.toLocaleString()}</span></div>
      ${ord.discountTotal > 0 ? `<div><span>Discount Savings</span><span>- PKR ${ord.discountTotal.toLocaleString()}</span></div>` : ''}
      <div><span>Delivery Charges</span><span>${ord.deliveryCharges === 0 ? 'Complimentary' : `PKR ${ord.deliveryCharges.toLocaleString()}`}</span></div>
      <div class="grand"><span>Total Amount</span><span>PKR ${ord.totalAmount.toLocaleString()}</span></div>
    </div>
    <p style="margin-top:32px;font-size:11px;color:#555555;text-align:center;font-family:sans-serif;">
      Thank you for choosing EHSAN COLLECTION. For client concierge inquiries, contact our WhatsApp support desk.
    </p>
  </div>
</body>
</html>`;
}

// ============================================================================
// 1. ORDERS MANAGEMENT TAB (9 STATUSES, PAYMENT STATUS, PERMITTED EDITS, NOTES, INVOICE)
// ============================================================================
export function AdminOrdersTab({
  orders,
  canEdit = true,
  initialFocusOrderId = null,
  onRefresh,
  onNotify,
}: {
  orders: Order[];
  canEdit?: boolean;
  initialFocusOrderId?: string | null;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [inspecting, setInspecting] = useState<Order | null>(null);

  // Permitted detail editing fields inside inspect modal
  const [editCustomerName, setEditCustomerName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editTracking, setEditTracking] = useState('');
  const [editPaymentStatus, setEditPaymentStatus] = useState<PaymentStatus>('UNPAID');
  const [editPaymentNote, setEditPaymentNote] = useState('');
  const [editOrderNote, setEditOrderNote] = useState('');
  const [savingDetails, setSavingDetails] = useState(false);

  const [newInternalNote, setNewInternalNote] = useState('');
  const [addingNote, setAddingNote] = useState(false);

  const filtered = orders.filter((o) => {
    const matchStatus = statusFilter === 'ALL' || o.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      o.orderNumber.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      o.customerPhone.toLowerCase().includes(q) ||
      o.city.toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  const openInspect = (ord: Order) => {
    setInspecting(ord);
    setEditCustomerName(ord.customerName);
    setEditPhone(ord.customerPhone);
    setEditEmail(ord.customerEmail || '');
    setEditCity(ord.city);
    setEditAddress(ord.deliveryAddress);
    setEditTracking(ord.trackingNumber || '');
    setEditPaymentStatus(ord.paymentStatus || 'UNPAID');
    setEditPaymentNote(ord.paymentNote || '');
    setEditOrderNote(ord.orderNote || '');
    setNewInternalNote('');
  };

  useEffect(() => {
    if (!initialFocusOrderId) return;
    const match = orders.find((o) => o.id === initialFocusOrderId);
    if (match) {
      openInspect(match);
    }
  }, [initialFocusOrderId, orders]);

  const customerPreviousOrders = useMemo(() => {
    if (!inspecting) return [];
    const emailLower = (inspecting.customerEmail || '').trim().toLowerCase();
    return orders.filter(
      (o) =>
        o.id !== inspecting.id &&
        ((inspecting.userId && o.userId === inspecting.userId) ||
          (emailLower && (o.customerEmail || '').trim().toLowerCase() === emailLower) ||
          (inspecting.customerPhone && o.customerPhone === inspecting.customerPhone)),
    );
  }, [inspecting, orders]);

  const handleStatusChange = async (orderId: string, status: OrderStatus, tracking?: string) => {
    try {
      const payload: { status: OrderStatus; trackingNumber?: string } = { status };
      if (tracking !== undefined) payload.trackingNumber = tracking;

      const res = await apiRequest<{ order: Order }>(`/api/admin/orders/${orderId}/status`, {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify(payload),
      });
      if (inspecting?.id === orderId) {
        openInspect(res.order);
      }
      onNotify(`Order ${res.order.orderNumber} updated (${status}).`);
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    }
  };

  const handleSavePermittedDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspecting) return;
    setSavingDetails(true);
    try {
      const res = await apiRequest<{ order: Order }>(`/api/admin/orders/${inspecting.id}`, {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify({
          customerName: editCustomerName,
          customerPhone: editPhone,
          customerEmail: editEmail,
          city: editCity,
          deliveryAddress: editAddress,
          trackingNumber: editTracking,
          paymentStatus: editPaymentStatus,
          paymentNote: editPaymentNote,
          orderNote: editOrderNote,
        }),
      });
      openInspect(res.order);
      onNotify(`Saved details for ${res.order.orderNumber}.`);
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSavingDetails(false);
    }
  };

  const handleAddInternalNote = async () => {
    if (!inspecting || !newInternalNote.trim()) return;
    setAddingNote(true);
    try {
      const res = await apiRequest<{ order: Order }>(`/api/admin/orders/${inspecting.id}/notes`, {
        method: 'POST',
        authMode: 'admin',
        body: JSON.stringify({ note: newInternalNote.trim() }),
      });
      openInspect(res.order);
      onNotify('Internal staff note added.');
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setAddingNote(false);
    }
  };

  const downloadHtmlInvoice = (ord: Order) => {
    const html = generateInvoiceHtml(ord);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Ehsan-Collection-Invoice-${ord.orderNumber}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportOrdersCsv = () => {
    downloadCsv(
      `ehsan-orders-${new Date().toISOString().slice(0, 10)}.csv`,
      ['OrderNumber', 'Date', 'Customer', 'Phone', 'City', 'PaymentMethod', 'PaymentStatus', 'Status', 'TotalPKR'],
      filtered.map((o) => [
        o.orderNumber,
        o.createdAt.slice(0, 10),
        o.customerName,
        o.customerPhone,
        o.city,
        o.paymentMethod,
        o.paymentStatus || 'UNPAID',
        o.status,
        o.totalAmount,
      ]),
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#35180F]/40 dark:text-[#F8E8C8]/45 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, customer, phone, city..."
            className={`${INPUT_CLS} pl-9`}
          />
        </div>

        <button
          type="button"
          onClick={exportOrdersCsv}
          className="px-4 py-2 bg-[#111111] hover:bg-[#222222] text-[#C69A43] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 self-start lg:self-auto"
        >
          <Download className="w-3.5 h-3.5" /> Export Orders CSV
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(['ALL', ...ORDER_STATUSES] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              statusFilter === st
                ? 'bg-[#C69A43] text-[#111111] border-[#C69A43] font-semibold'
                : 'bg-white border-[#EAE7E1] text-[#111111]/75 hover:border-[#C69A43]'
            }`}
          >
            {st.replace(/_/g, ' ')}
          </button>
        ))}
      </div>

      <div className={`${CARD_CLS} overflow-x-auto`}>
        <table className="w-full text-left text-sm">
          <thead className={TH_CLS}>
            <tr>
              <th className="py-3.5 px-4">Order #</th>
              <th className="py-3.5 px-4">Customer</th>
              <th className="py-3.5 px-4">City</th>
              <th className="py-3.5 px-4">Payment</th>
              <th className="py-3.5 px-4">Order Status</th>
              <th className="py-3.5 px-4 text-right">Total</th>
              <th className="py-3.5 px-4 text-right">Inspect</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAE7E1]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-xs text-[#111111]/60">
                  No matching orders found.
                </td>
              </tr>
            ) : (
              filtered.map((ord) => (
                <tr key={ord.id} className="hover:bg-[#F8F5EF]/70">
                  <td className="py-3 px-4">
                    <span className="font-mono text-xs font-semibold text-[#111111] block">
                      {ord.orderNumber}
                    </span>
                    <span className="text-[11px] text-[#111111]/55">
                      {formatShortDate(ord.createdAt)}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-[#111111]">{ord.customerName}</p>
                    <p className="text-[11px] text-[#111111]/60">{ord.customerPhone}</p>
                  </td>
                  <td className="py-3 px-4 text-xs">{ord.city}</td>
                  <td className="py-3 px-4 text-xs">
                    <span className="block font-medium">{ord.paymentMethod.replace(/_/g, ' ')}</span>
                    <span className="text-[10px] font-mono text-[#9E741E]">
                      {ord.paymentStatus || 'UNPAID'}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <select
                      disabled={!canEdit}
                      aria-label={`Status for ${ord.orderNumber}`}
                      value={ord.status}
                      onChange={(e) => handleStatusChange(ord.id, e.target.value as OrderStatus)}
                      className="rounded-lg border border-[#EAE7E1] bg-white px-2.5 py-1 text-xs font-medium text-[#111111]"
                    >
                      {ORDER_STATUSES.map((s) => (
                        <option
                          key={s}
                          value={s}
                          disabled={s === 'REFUNDED' && ord.status === 'REFUNDED'}
                        >
                          {s === 'REFUNDED' && ord.status === 'REFUNDED' ? 'REFUNDED (Done)' : s}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-4 text-right font-semibold tabular-nums">
                    {formatPKR(ord.totalAmount)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => openInspect(ord)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#9E741E] hover:text-[#111111] hover:underline"
                    >
                      <Eye className="w-3.5 h-3.5" /> Inspect
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Order Inspection, Permitted Edits, Notes, Timeline & Invoice Modal */}
      {inspecting && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setInspecting(null)}
        >
          <div
            className={`${CARD_CLS} max-w-3xl w-full p-6 sm:p-8 space-y-5 max-h-[92vh] overflow-y-auto`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#35180F]/10 dark:border-[#C99A35]/20">
              <div>
                <p className="font-mono text-xs text-[#650B19] dark:text-[#C99A35] font-semibold">
                  {inspecting.orderNumber} · {formatShortDate(inspecting.createdAt)}
                </p>
                <h3 className="font-serif text-2xl font-semibold">{inspecting.customerName}</h3>
              </div>
              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => downloadHtmlInvoice(inspecting)}
                  className="px-3 py-1.5 rounded-lg border border-[#35180F]/20 dark:border-[#C99A35]/30 text-xs font-medium inline-flex items-center gap-1.5 hover:border-[#650B19]"
                >
                  <Download className="w-3.5 h-3.5" /> Download Invoice
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg border border-[#35180F]/20 dark:border-[#C99A35]/30 text-xs font-medium inline-flex items-center gap-1.5 hover:border-[#650B19]"
                >
                  <Printer className="w-3.5 h-3.5" /> Print Slip
                </button>
                <button type="button" onClick={() => setInspecting(null)} className="p-1.5">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Permitted Order Detail Editor (Confirmed Totals Remain Locked) */}
            <form onSubmit={handleSavePermittedDetails} className={`${SUBCARD_CLS} p-4 space-y-3`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#650B19] dark:text-[#C99A35]">
                  Delivery, Customer &amp; Payment Details
                </span>
                <span className="text-[11px] text-[#35180F]/60 dark:text-[#F8E8C8]/60 inline-flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Order Total Locked ({formatPKR(inspecting.totalAmount)})
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block mb-1 font-medium">Customer Name</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={editCustomerName}
                    onChange={(e) => setEditCustomerName(e.target.value)}
                    className={`${INPUT_CLS} text-xs`}
                  />
                </div>
                <div>
                  <label className="block mb-1 font-medium">Phone</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className={`${INPUT_CLS} text-xs font-mono`}
                  />
                </div>
                <div>
                  <label className="block mb-1 font-medium">Email</label>
                  <input
                    type="email"
                    disabled={!canEdit}
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className={`${INPUT_CLS} text-xs`}
                  />
                </div>
                <div>
                  <label className="block mb-1 font-medium">City</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={editCity}
                    onChange={(e) => setEditCity(e.target.value)}
                    className={`${INPUT_CLS} text-xs`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block mb-1 font-medium">Delivery Address</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                    className={`${INPUT_CLS} text-xs`}
                  />
                </div>
                <div>
                  <label className="block mb-1 font-medium">Courier Tracking ID</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={editTracking}
                    onChange={(e) => setEditTracking(e.target.value)}
                    placeholder="TCS / Leopards AWB"
                    className={`${INPUT_CLS} text-xs font-mono`}
                  />
                </div>
                <div>
                  <label className="block mb-1 font-medium">Payment Status</label>
                  <select
                    disabled={!canEdit}
                    value={editPaymentStatus}
                    onChange={(e) => setEditPaymentStatus(e.target.value as PaymentStatus)}
                    className={`${INPUT_CLS} text-xs`}
                  >
                    {PAYMENT_STATUSES.map((ps) => (
                      <option
                        key={ps}
                        value={ps}
                        disabled={
                          ps === 'REFUNDED' &&
                          inspecting.paymentStatus === 'REFUNDED' &&
                          editPaymentStatus !== 'REFUNDED'
                        }
                      >
                        {ps === 'REFUNDED' && inspecting.paymentStatus === 'REFUNDED'
                          ? 'REFUNDED (Already Refunded)'
                          : ps.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block mb-1 font-medium">Payment Ref / Note</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={editPaymentNote}
                    onChange={(e) => setEditPaymentNote(e.target.value)}
                    className={`${INPUT_CLS} text-xs`}
                  />
                </div>
              </div>
              {canEdit && (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingDetails}
                    className="px-4 py-2 rounded-lg bg-[#111111] hover:bg-[#222222] text-[#C69A43] text-xs font-semibold"
                  >
                    {savingDetails ? 'SAVING...' : 'SAVE ORDER DETAILS'}
                  </button>
                </div>
              )}
            </form>

            {/* Items & Totals with Thumbnails */}
            <div className="divide-y divide-[#EAE7E1] border-y border-[#EAE7E1]">
              {inspecting.items.map((item, idx) => (
                <div key={idx} className="py-3 flex items-center justify-between gap-3 text-sm">
                  <div className="flex items-center gap-3 min-w-0">
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="w-12 h-14 object-cover rounded-lg border border-[#EAE7E1] shrink-0 bg-[#F8F5EF]"
                      />
                    ) : (
                      <div className="w-12 h-14 rounded-lg border border-[#EAE7E1] bg-[#F8F5EF] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="font-medium text-[#111111] truncate">{item.name}</p>
                      <p className="text-xs text-[#111111]/60">
                        SKU {item.sku} · {item.size} · {item.color} · Qty {item.quantity} × {formatPKR(item.price)}
                      </p>
                    </div>
                  </div>
                  <span className="font-semibold tabular-nums shrink-0 text-[#111111]">
                    {formatPKR(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-1 text-xs text-[#111111]/75">
              <div className="flex justify-between">
                <span>Catalog Subtotal</span>
                <span className="tabular-nums">{formatPKR(inspecting.subtotal)}</span>
              </div>
              {inspecting.couponCode && (
                <div className="flex justify-between text-[#9E741E]">
                  <span>Promo Code ({inspecting.couponCode})</span>
                  <span className="tabular-nums">− {formatPKR(inspecting.couponDiscount || 0)}</span>
                </div>
              )}
              {inspecting.discountTotal > 0 && (
                <div className="flex justify-between text-[#9E741E]">
                  <span>Total Discount Savings</span>
                  <span className="tabular-nums">− {formatPKR(inspecting.discountTotal)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Delivery Charges</span>
                <span className="tabular-nums">
                  {inspecting.deliveryCharges === 0 ? 'Complimentary' : formatPKR(inspecting.deliveryCharges)}
                </span>
              </div>
            </div>

            {/* Customer Previous Orders History */}
            <div className={`${SUBCARD_CLS} p-4 space-y-2 print:hidden`}>
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#111111]">
                  Customer Previous Orders ({customerPreviousOrders.length})
                </p>
                <span className="text-[11px] text-[#111111]/60">Matched by client phone / email / account</span>
              </div>
              {customerPreviousOrders.length === 0 ? (
                <p className="text-xs text-[#111111]/55">First order recorded for this customer profile.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto">
                  {customerPreviousOrders.map((prevOrd) => (
                    <button
                      key={prevOrd.id}
                      type="button"
                      onClick={() => openInspect(prevOrd)}
                      className="text-left p-2.5 rounded-lg bg-white border border-[#EAE7E1] hover:border-[#C69A43] flex items-center justify-between gap-2 text-xs transition-colors"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-semibold text-[#111111] block">
                          {prevOrd.orderNumber}
                        </span>
                        <span className="text-[11px] text-[#111111]/55">
                          {formatShortDate(prevOrd.createdAt)} · {prevOrd.status}
                        </span>
                      </div>
                      <span className="font-semibold tabular-nums text-[#9E741E] shrink-0">
                        {formatPKR(prevOrd.totalAmount)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Internal Admin Notes + Status History */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 print:hidden">
              <div className={`${SUBCARD_CLS} p-4 space-y-2.5`}>
                <p className="text-xs font-semibold uppercase tracking-wider">Internal Staff Notes</p>
                {canEdit && (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newInternalNote}
                      onChange={(e) => setNewInternalNote(e.target.value)}
                      placeholder="Add internal coordination note..."
                      className={`${INPUT_CLS} text-xs`}
                    />
                    <button
                      type="button"
                      disabled={addingNote || !newInternalNote.trim()}
                      onClick={handleAddInternalNote}
                      className="px-3 py-1.5 rounded-lg bg-[#111111] text-[#C69A43] text-xs font-semibold shrink-0 disabled:opacity-50"
                    >
                      Add
                    </button>
                  </div>
                )}
                <div className="space-y-2 max-h-36 overflow-y-auto text-xs">
                  {(inspecting.internalNotes || []).length === 0 ? (
                    <p className="text-[#111111]/55">No internal notes yet.</p>
                  ) : (
                    inspecting.internalNotes?.map((n) => (
                      <div key={n.id} className="p-2 rounded bg-white border border-[#EAE7E1]">
                        <p>{n.note}</p>
                        <p className="text-[10px] text-[#111111]/55 mt-0.5">
                          {n.actorEmail} · {formatShortDate(n.createdAt)}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className={`${SUBCARD_CLS} p-4 space-y-2.5`}>
                <p className="text-xs font-semibold uppercase tracking-wider">Status History Timeline</p>
                <div className="space-y-2 max-h-44 overflow-y-auto text-xs">
                  {(inspecting.statusHistory || []).length === 0 ? (
                    <p className="text-[#111111]/55">Order created ({inspecting.status})</p>
                  ) : (
                    inspecting.statusHistory?.map((h) => (
                      <div key={h.id} className="p-2 rounded bg-white border border-[#EAE7E1]">
                        <span className="font-mono font-semibold text-[#9E741E]">
                          {h.fromStatus} → {h.toStatus}
                        </span>
                        <p className="mt-0.5">{h.note}</p>
                        <p className="text-[10px] text-[#111111]/55">
                          {h.actorEmail} · {formatShortDate(h.createdAt)}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EAE7E1]">
              <div className="text-base font-semibold tabular-nums">
                Total: <span className="text-[#111111]">{formatPKR(inspecting.totalAmount)}</span>
              </div>
              <div className="flex items-center gap-2 print:hidden">
                <a
                  href={buildWhatsAppUrl(
                    inspecting.customerPhone,
                    `Assalam-o-Alaikum ${inspecting.customerName}, update on your EHSAN COLLECTION Order ${inspecting.orderNumber}: Status is now ${inspecting.status}${editTracking ? ` (Tracking ID: ${editTracking})` : ''}. Thank you for shopping with us!`,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-lg bg-[#111111] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#C69A43]" />
                  WhatsApp Client
                </a>
                <select
                  disabled={!canEdit}
                  value={inspecting.status}
                  onChange={(e) =>
                    handleStatusChange(inspecting.id, e.target.value as OrderStatus, editTracking)
                  }
                  className="rounded-lg border border-[#C69A43] bg-white px-3 py-2 text-xs font-semibold text-[#111111]"
                >
                  {ORDER_STATUSES.map((s) => (
                    <option
                      key={s}
                      value={s}
                      disabled={s === 'REFUNDED' && inspecting.status === 'REFUNDED'}
                    >
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 2. INVENTORY MANAGEMENT TAB
// ============================================================================
export interface InventoryProductItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  stockQuantity: number;
  lowStockThreshold: number;
  variants?: ProductVariant[];
}

export function AdminInventoryTab({
  inventoryProducts,
  logs,
  canEdit = true,
  onRefresh,
  onNotify,
}: {
  inventoryProducts: InventoryProductItem[];
  logs: InventoryLog[];
  canEdit?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [search, setSearch] = useState('');
  const [adjustingProd, setAdjustingProd] = useState<InventoryProductItem | null>(null);
  const [variantSku, setVariantSku] = useState('');
  const [adjustType, setAdjustType] = useState<'STOCK_IN' | 'STOCK_OUT' | 'ADJUSTMENT'>('STOCK_IN');
  const [adjustQty, setAdjustQty] = useState('10');
  const [adjustNote, setAdjustNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const filtered = inventoryProducts.filter((p) => {
    const q = search.trim().toLowerCase();
    return !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
  });

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingProd || !adjustNote.trim()) {
      onNotify('An audit reason note is mandatory for stock adjustments.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/api/admin/inventory/adjust', {
        method: 'POST',
        authMode: 'admin',
        body: JSON.stringify({
          productId: adjustingProd.id,
          variantSku: variantSku || undefined,
          type: adjustType,
          quantity: Number(adjustQty),
          note: adjustNote.trim(),
        }),
      });
      setAdjustingProd(null);
      setAdjustNote('');
      setVariantSku('');
      onNotify('Inventory updated and logged.');
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const exportInventoryCsv = () => {
    downloadCsv(
      `ehsan-inventory-${new Date().toISOString().slice(0, 10)}.csv`,
      ['SKU', 'Product', 'Category', 'AvailableStock', 'LowThreshold', 'VariantsCount'],
      inventoryProducts.map((p) => [
        p.sku,
        p.name,
        p.category,
        p.stockQuantity,
        p.lowStockThreshold,
        p.variants?.length || 0,
      ]),
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#35180F]/40 dark:text-[#F8E8C8]/45 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter SKU or garment..."
            className={`${INPUT_CLS} pl-9`}
          />
        </div>
        <button
          type="button"
          onClick={exportInventoryCsv}
          className="px-4 py-2 rounded-lg bg-[#111111] hover:bg-[#222222] text-[#C69A43] text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" /> Export Inventory CSV
        </button>
      </div>

      <div className={`${CARD_CLS} overflow-x-auto`}>
        <div className="px-5 py-4 border-b border-[#EAE7E1] flex items-center justify-between">
          <h3 className="font-serif text-xl font-semibold">Live Stock Ledger</h3>
          <span className="text-xs text-[#111111]/60">
            Automatic checkout deduction &amp; variant synchronization
          </span>
        </div>
        <table className="w-full text-left text-sm">
          <thead className={TH_CLS}>
            <tr>
              <th className="py-3 px-4">SKU</th>
              <th className="py-3 px-4">Product</th>
              <th className="py-3 px-4 text-right">Available</th>
              <th className="py-3 px-4 text-right">Threshold</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAE7E1]">
            {filtered.map((p) => {
              const isOut = p.stockQuantity <= 0;
              const isLow = !isOut && p.stockQuantity <= p.lowStockThreshold;
              return (
                <tr key={p.id} className="hover:bg-[#F8F5EF]/70">
                  <td className="py-3 px-4 font-mono text-xs">{p.sku}</td>
                  <td className="py-3 px-4">
                    <span className="font-medium block">{p.name}</span>
                    {p.variants && p.variants.length > 0 && (
                      <span className="text-[11px] text-[#111111]/60">
                        {p.variants.map((v) => `${v.size}/${v.color}: ${v.stockQuantity}`).join(' · ')}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right font-semibold tabular-nums">
                    {p.stockQuantity}
                  </td>
                  <td className="py-3 px-4 text-right text-xs text-[#111111]/60 tabular-nums">
                    {p.lowStockThreshold}
                  </td>
                  <td className="py-3 px-4 text-xs font-medium">
                    {isOut ? (
                      <span className="inline-flex items-center gap-1 text-red-700">
                        <AlertTriangle className="w-3.5 h-3.5" /> Out of Stock
                      </span>
                    ) : isLow ? (
                      <span className="inline-flex items-center gap-1 text-amber-700">
                        <AlertTriangle className="w-3.5 h-3.5" /> Low Stock Alert
                      </span>
                    ) : (
                      <span className="text-emerald-700">Healthy</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          setAdjustingProd(p);
                          setVariantSku(p.variants?.[0]?.sku || '');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#9E741E] hover:text-[#111111] hover:underline"
                      >
                        <ArrowDownUp className="w-3.5 h-3.5" /> Stock In / Out
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Stock Movement History */}
      <div className={`${CARD_CLS} overflow-x-auto`}>
        <div className="px-5 py-4 border-b border-[#EAE7E1]">
          <h3 className="font-serif text-xl font-semibold">Stock Movement Audit Log</h3>
        </div>
        <table className="w-full text-left text-xs">
          <thead className={TH_CLS}>
            <tr>
              <th className="py-3 px-4">Date</th>
              <th className="py-3 px-4">SKU · Product</th>
              <th className="py-3 px-4">Type</th>
              <th className="py-3 px-4 text-right">Delta</th>
              <th className="py-3 px-4 text-right">New Stock</th>
              <th className="py-3 px-4">Reason &amp; Actor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAE7E1]">
            {logs.map((log) => (
              <tr key={log.id}>
                <td className="py-2.5 px-4 text-[#111111]/65">
                  {formatShortDate(log.createdAt)}
                </td>
                <td className="py-2.5 px-4">
                  <span className="font-mono font-semibold">{log.variantSku || log.sku}</span> · {log.productName}
                </td>
                <td className="py-2.5 px-4 font-medium">{log.type}</td>
                <td
                  className={`py-2.5 px-4 text-right font-mono font-semibold tabular-nums ${
                    log.quantityDelta >= 0 ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {log.quantityDelta >= 0 ? `+${log.quantityDelta}` : log.quantityDelta}
                </td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums">{log.newStock}</td>
                <td className="py-2.5 px-4 text-[#111111]/70">
                  {log.note} ({log.actorEmail})
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {adjustingProd && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setAdjustingProd(null)}
        >
          <form
            onSubmit={handleAdjust}
            onClick={(e) => e.stopPropagation()}
            className={`${CARD_CLS} max-w-md w-full p-6 space-y-4`}
          >
            <h3 className="font-serif text-2xl font-semibold">Adjust Inventory: {adjustingProd.name}</h3>
            {adjustingProd.variants && adjustingProd.variants.length > 0 && (
              <div>
                <label className="block text-xs font-medium mb-1">Select Variation</label>
                <select
                  value={variantSku}
                  onChange={(e) => setVariantSku(e.target.value)}
                  className={INPUT_CLS}
                >
                  {adjustingProd.variants.map((v) => (
                    <option key={v.sku} value={v.sku}>
                      {v.sku} — {v.size} / {v.color} (Stock: {v.stockQuantity})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-medium mb-1">Movement Type</label>
              <select
                value={adjustType}
                onChange={(e) =>
                  setAdjustType(e.target.value as 'STOCK_IN' | 'STOCK_OUT' | 'ADJUSTMENT')
                }
                className={INPUT_CLS}
              >
                <option value="STOCK_IN">Stock In (Add Units)</option>
                <option value="STOCK_OUT">Stock Out (Remove Units)</option>
                <option value="ADJUSTMENT">Exact Audit Count</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Quantity *</label>
              <input
                type="number"
                required
                min={adjustType === 'ADJUSTMENT' ? 0 : 1}
                value={adjustQty}
                onChange={(e) => setAdjustQty(e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Mandatory Audit Reason *</label>
              <input
                type="text"
                required
                value={adjustNote}
                onChange={(e) => setAdjustNote(e.target.value)}
                placeholder="e.g. New Lahore atelier batch received"
                className={INPUT_CLS}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAdjustingProd(null)}
                className="px-4 py-2 rounded-lg border border-[#EAE7E1] text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 bg-[#111111] hover:bg-[#222222] text-[#C69A43] rounded-lg text-xs font-semibold"
              >
                {submitting ? 'SAVING...' : 'RECORD MOVEMENT'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 3. CUSTOMERS DIRECTORY TAB
// ============================================================================
export interface CustomerRecord {
  key: string;
  id: string | null;
  name: string;
  email: string;
  phone: string;
  city: string;
  primaryAddress?: string;
  registered: boolean;
  registeredAt?: string | null;
  customerStatus?: 'Active' | 'VIP' | 'Suspended';
  adminNotes?: string;
  orderCount: number;
  totalSpent: number;
  lastOrderAt: string | null;
  orders: Order[];
}

export function AdminCustomersTab({
  customers,
  canEdit = true,
  onRefresh,
  onNotify,
}: {
  customers: CustomerRecord[];
  canEdit?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Active' | 'VIP' | 'Suspended'>('ALL');
  const [selected, setSelected] = useState<CustomerRecord | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editStatus, setEditStatus] = useState<'Active' | 'VIP' | 'Suspended'>('Active');
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = customers.filter((c) => {
    const st = c.customerStatus || 'Active';
    if (statusFilter !== 'ALL' && st !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    return (
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      c.city.toLowerCase().includes(q) ||
      (c.primaryAddress || '').toLowerCase().includes(q)
    );
  });

  const openCustomerModal = (c: CustomerRecord) => {
    setSelected(c);
    setEditName(c.name);
    setEditPhone(c.phone);
    setEditStatus(c.customerStatus || 'Active');
    setEditNotes(c.adminNotes || '');
  };

  const saveCustomerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected?.id) return;
    setSaving(true);
    try {
      await apiRequest(`/api/admin/customers/${selected.id}`, {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify({
          name: editName,
          phone: editPhone,
          customerStatus: editStatus,
          adminNotes: editNotes,
        }),
      });
      onNotify(`Updated customer ${editName}.`);
      setSelected(null);
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const exportCustomersCsv = () => {
    downloadCsv(
      `ehsan-customers-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Name', 'Email', 'Phone', 'City', 'Address', 'RegisteredDate', 'AccountType', 'Status', 'Orders', 'TotalSpentPKR'],
      filtered.map((c) => [
        c.name,
        c.email,
        c.phone,
        c.city,
        c.primaryAddress || '',
        c.registeredAt ? c.registeredAt.slice(0, 10) : '',
        c.registered ? 'Registered' : 'Guest',
        c.customerStatus || 'Active',
        c.orderCount,
        c.totalSpent,
      ]),
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-[#111111]/40 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer name, phone, city, address..."
              className={`${INPUT_CLS} pl-9`}
            />
          </div>
          <select
            aria-label="Filter by customer status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className={`${INPUT_CLS} w-auto text-xs`}
          >
            <option value="ALL">All Statuses</option>
            <option value="Active">Active</option>
            <option value="VIP">VIP Clients</option>
            <option value="Suspended">Suspended</option>
          </select>
        </div>
        <button
          type="button"
          onClick={exportCustomersCsv}
          className="px-4 py-2 rounded-lg bg-[#111111] hover:bg-[#222222] text-[#C69A43] text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" /> Export Customers CSV
        </button>
      </div>

      <div className={`${CARD_CLS} overflow-x-auto`}>
        <table className="w-full text-left text-sm">
          <thead className={TH_CLS}>
            <tr>
              <th className="py-3.5 px-4">Client</th>
              <th className="py-3.5 px-4">Phone</th>
              <th className="py-3.5 px-4">Address &amp; City</th>
              <th className="py-3.5 px-4">Registered</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4 text-right">Orders</th>
              <th className="py-3.5 px-4 text-right">Total Spent</th>
              <th className="py-3.5 px-4 text-right">Profile</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAE7E1]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-xs text-[#111111]/60">
                  No customers match your filter.
                </td>
              </tr>
            ) : (
              filtered.map((c) => {
                const st = c.customerStatus || 'Active';
                return (
                  <tr key={c.key} className="hover:bg-[#F8F5EF]/70">
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#111111]">{c.name}</p>
                      <p className="text-[11px] text-[#111111]/60">{c.email}</p>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono whitespace-nowrap">{c.phone}</td>
                    <td className="py-3 px-4 text-xs max-w-[220px]">
                      <span className="block truncate font-medium text-[#111111]">
                        {c.primaryAddress || '—'}
                      </span>
                      <span className="text-[11px] text-[#111111]/60">{c.city || '—'}</span>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#111111]/70 whitespace-nowrap">
                      {c.registeredAt ? formatShortDate(c.registeredAt) : 'Guest Checkout'}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span
                        className={`px-2 py-0.5 rounded border font-semibold ${
                          st === 'VIP'
                            ? 'border-[#C69A43] text-[#9E741E] bg-[#F8F5EF]'
                            : st === 'Suspended'
                              ? 'border-red-300 text-red-700 bg-red-50'
                              : 'border-[#EAE7E1] text-[#111111]/75'
                        }`}
                      >
                        {st} · {c.registered ? 'Registered' : 'Guest'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">{c.orderCount}</td>
                    <td className="py-3 px-4 text-right font-semibold text-[#9E741E] tabular-nums">
                      {formatPKR(c.totalSpent)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openCustomerModal(c)}
                        className="text-xs font-semibold text-[#9E741E] hover:text-[#111111] hover:underline"
                      >
                        View / Manage
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {selected && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className={`${CARD_CLS} max-w-2xl w-full p-6 space-y-5 max-h-[88vh] overflow-y-auto`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EAE7E1]">
              <div>
                <h3 className="font-serif text-2xl font-semibold text-[#111111]">{selected.name}</h3>
                <p className="text-xs text-[#111111]/65 mt-0.5">
                  {selected.email} · {selected.phone} · {selected.city}
                </p>
                {selected.primaryAddress && (
                  <p className="text-xs text-[#111111]/75 mt-1">
                    <strong>Primary Address:</strong> {selected.primaryAddress}
                  </p>
                )}
                <p className="text-[11px] text-[#9E741E] mt-1">
                  {selected.registered
                    ? `Registered: ${selected.registeredAt ? formatShortDate(selected.registeredAt) : 'Yes'}`
                    : 'Guest Customer'} · Lifetime Spend: {formatPKR(selected.totalSpent)} ({selected.orderCount} orders)
                </p>
              </div>
              <button type="button" onClick={() => setSelected(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            {selected.registered && selected.id && canEdit && (
              <form onSubmit={saveCustomerProfile} className={`${SUBCARD_CLS} p-4 space-y-3`}>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#9E741E]">
                  Manage Customer Account
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block mb-1 font-medium">Name</label>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className={`${INPUT_CLS} text-xs`}
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">Phone</label>
                    <input
                      type="text"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className={`${INPUT_CLS} text-xs font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">Account Status</label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as 'Active' | 'VIP' | 'Suspended')}
                      className={`${INPUT_CLS} text-xs`}
                    >
                      <option value="Active">Active</option>
                      <option value="VIP">VIP Client</option>
                      <option value="Suspended">Suspended (Blocks Login)</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block mb-1 text-xs font-medium">Concierge Notes</label>
                  <textarea
                    rows={2}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Tailoring preferences, VIP notes..."
                    className={`${INPUT_CLS} text-xs`}
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-lg bg-[#111111] text-[#C69A43] text-xs font-semibold"
                  >
                    {saving ? 'SAVING...' : 'UPDATE CUSTOMER'}
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#111111]/70">
                Order History ({selected.orders.length})
              </p>
              {selected.orders.map((ord) => (
                <div
                  key={ord.id}
                  className={`${SUBCARD_CLS} p-3 flex justify-between items-center text-xs`}
                >
                  <div>
                    <span className="font-mono font-semibold text-[#111111]">
                      {ord.orderNumber}
                    </span>
                    <span className="text-[#111111]/65 ml-2">
                      {formatShortDate(ord.createdAt)}
                    </span>
                    <span className="block mt-0.5 text-[#111111]/75">Status: {ord.status}</span>
                  </div>
                  <span className="font-semibold tabular-nums text-[#9E741E]">{formatPKR(ord.totalAmount)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 4. CLIENT INQUIRIES & MESSAGES INBOX TAB
// ============================================================================
const INQUIRY_STATUSES: InquiryStatus[] = ['New', 'Read', 'In Progress', 'Replied', 'Closed'];

export function AdminMessagesTab({
  messages,
  canEdit = true,
  canDelete = true,
  onRefresh,
  onNotify,
}: {
  messages: ContactMessage[];
  canEdit?: boolean;
  canDelete?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [statusFilter, setStatusFilter] = useState<'all' | InquiryStatus>('all');
  const [search, setSearch] = useState('');
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [deletingMsg, setDeletingMsg] = useState<ContactMessage | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const filtered = messages.filter((m) => {
    const st: InquiryStatus = m.inquiryStatus || (m.read ? 'Read' : 'New');
    if (statusFilter !== 'all' && st !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    return (
      !q ||
      m.name.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      m.phone.toLowerCase().includes(q) ||
      m.subject.toLowerCase().includes(q) ||
      m.message.toLowerCase().includes(q)
    );
  });

  const updateInquiry = async (msg: ContactMessage, nextStatus: InquiryStatus, replyNote?: string) => {
    try {
      await apiRequest(`/api/admin/messages/${msg.id}`, {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify({
          inquiryStatus: nextStatus,
          adminReplyNote: replyNote !== undefined ? replyNote : msg.adminReplyNote || '',
        }),
      });
      onNotify(`Inquiry from ${msg.name} saved (${nextStatus}).`);
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    }
  };

  const toggleRead = async (msg: ContactMessage) => {
    try {
      await apiRequest(`/api/admin/messages/${msg.id}/read`, {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify({ read: !msg.read }),
      });
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    }
  };

  const executeDelete = async () => {
    if (!deletingMsg) return;
    setDeleteBusy(true);
    try {
      await apiRequest(`/api/admin/messages/${deletingMsg.id}`, {
        method: 'DELETE',
        authMode: 'admin',
      });
      onNotify(`Inquiry from ${deletingMsg.name} permanently deleted.`, 'info');
      setDeletingMsg(null);
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#35180F]/40 dark:text-[#F8E8C8]/45 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search client inquiries..."
            className={`${INPUT_CLS} pl-9`}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['all', ...INQUIRY_STATUSES] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              statusFilter === st
                ? 'bg-[#C69A43] text-[#111111] border-[#C69A43] font-semibold'
                : 'bg-white border-[#EAE7E1] hover:border-[#C69A43]'
            }`}
          >
            {st === 'all' ? `All (${messages.length})` : st}
          </button>
        ))}
      </div>
    </div>

    {filtered.length === 0 ? (
      <div className={`${CARD_CLS} p-12 text-center text-sm text-[#111111]/60`}>
        No customer inquiries found.
      </div>
    ) : (
      <div className="space-y-3">
        {filtered.map((msg) => {
          const currentStatus: InquiryStatus = msg.inquiryStatus || (msg.read ? 'Read' : 'New');
          const noteVal =
            draftNotes[msg.id] !== undefined ? draftNotes[msg.id] : msg.adminReplyNote || '';
          return (
            <div
              key={msg.id}
              className={`${CARD_CLS} p-5 space-y-3 ${
                msg.read ? '' : 'border-[#C69A43]'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#EAE7E1]">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-serif text-lg font-semibold">{msg.subject}</h3>
                    <span className="text-[11px] font-semibold text-[#9E741E] uppercase tracking-wider">
                      {currentStatus}
                    </span>
                  </div>
                  <p className="text-xs text-[#111111]/65">
                    From <strong>{msg.name}</strong>
                    {msg.email ? ` · ${msg.email}` : ''}
                    {msg.phone ? ` · ${msg.phone}` : ''} · {formatShortDate(msg.createdAt)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canEdit && (
                    <select
                      aria-label={`Inquiry status for ${msg.name}`}
                      value={currentStatus}
                      onChange={(e) => updateInquiry(msg, e.target.value as InquiryStatus, noteVal)}
                      className="rounded border border-[#EAE7E1] bg-white px-2.5 py-1.5 text-xs font-medium"
                    >
                      {INQUIRY_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  )}
                  {msg.phone && (
                    <a
                      href={buildWhatsAppUrl(
                        msg.phone,
                        `Assalam-o-Alaikum ${msg.name}, thank you for contacting EHSAN COLLECTION regarding "${msg.subject}".`,
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded bg-[#111111] text-white text-xs font-medium inline-flex items-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-[#C69A43]" /> WhatsApp
                    </a>
                  )}
                  {msg.email && (
                    <a
                      href={`mailto:${msg.email}?subject=Re: ${encodeURIComponent(msg.subject)}`}
                      className="px-3 py-1.5 rounded border border-[#EAE7E1] text-xs font-medium inline-flex items-center gap-1 hover:border-[#C69A43]"
                    >
                      <Mail className="w-3.5 h-3.5" /> Email
                    </a>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => toggleRead(msg)}
                      title={msg.read ? 'Mark Unread' : 'Mark Read'}
                      className="p-1.5 rounded border border-[#EAE7E1] hover:border-[#C69A43]"
                    >
                      {msg.read ? <Mail className="w-4 h-4" /> : <MailOpen className="w-4 h-4" />}
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setDeletingMsg(msg)}
                      title="Delete Inquiry"
                      className="p-1.5 rounded border border-[#EAE7E1] hover:text-red-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
              <p className="text-sm text-[#111111]/85 leading-relaxed whitespace-pre-line">
                {msg.message}
              </p>

              {canEdit && (
                <div className={`${SUBCARD_CLS} p-3 flex flex-col sm:flex-row gap-2`}>
                  <input
                    type="text"
                    value={noteVal}
                    onChange={(e) => setDraftNotes({ ...draftNotes, [msg.id]: e.target.value })}
                    placeholder="Concierge reply summary or internal note..."
                    className={`${INPUT_CLS} text-xs flex-1`}
                  />
                  <button
                    type="button"
                    onClick={() => updateInquiry(msg, currentStatus, noteVal)}
                    className="px-3.5 py-1.5 rounded-lg bg-[#111111] text-[#C69A43] text-xs font-semibold shrink-0"
                  >
                    Save Note
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    )}

    {deletingMsg && (
      <div
        className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
        onClick={() => !deleteBusy && setDeletingMsg(null)}
      >
        <div className={`${CARD_CLS} max-w-md w-full p-6 space-y-4`} onClick={(e) => e.stopPropagation()}>
          <h3 className="font-serif text-2xl font-semibold">Delete Customer Inquiry</h3>
          <p className="text-sm text-[#111111]/80">
            Permanently delete the inquiry &ldquo;<strong>{deletingMsg.subject}</strong>&rdquo; from{' '}
            <strong>{deletingMsg.name}</strong>?
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={deleteBusy}
              onClick={() => setDeletingMsg(null)}
              className="px-4 py-2 rounded-lg border border-[#EAE7E1] text-xs disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleteBusy}
              onClick={executeDelete}
              className="px-5 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold disabled:opacity-50"
            >
              {deleteBusy ? 'DELETING...' : 'DELETE INQUIRY'}
            </button>
          </div>
        </div>
      </div>
    )}
  </div>
);
}

// ============================================================================
// 5. CUSTOMER REVIEWS MODERATION TAB
// ============================================================================
export function AdminReviewsTab({
  reviews,
  canPublish = true,
  canDelete = true,
  onRefresh,
  onNotify,
}: {
  reviews: Review[];
  canPublish?: boolean;
  canDelete?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ReviewStatus>('All');
  const [ratingFilter, setRatingFilter] = useState<string>('All');
  const [deletingRev, setDeletingRev] = useState<Review | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const filtered = reviews.filter((r) => {
    const st: ReviewStatus = r.status || 'Approved';
    if (statusFilter !== 'All' && st !== statusFilter) return false;
    if (ratingFilter !== 'All' && r.rating !== Number(ratingFilter)) return false;
    const q = search.trim().toLowerCase();
    return (
      !q ||
      r.customerName.toLowerCase().includes(q) ||
      r.productName.toLowerCase().includes(q) ||
      r.comment.toLowerCase().includes(q)
    );
  });

  const handleModerate = async (review: Review, status: ReviewStatus) => {
    try {
      await apiRequest(`/api/admin/reviews/${review.id}/status`, {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify({ status }),
      });
      onNotify(`Review by ${review.customerName} set to ${status}.`);
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    }
  };

  const executeDelete = async () => {
    if (!deletingRev) return;
    setDeleteBusy(true);
    try {
      await apiRequest(`/api/admin/reviews/${deletingRev.id}`, {
        method: 'DELETE',
        authMode: 'admin',
      });
      onNotify(`Review by ${deletingRev.customerName} permanently removed.`, 'info');
      setDeletingRev(null);
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-4 h-4 text-[#111111]/40 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reviews by customer or garment..."
            className={`${INPUT_CLS} pl-9`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['All', 'Pending', 'Approved', 'Rejected', 'Hidden'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                statusFilter === st
                  ? 'bg-[#C69A43] text-[#111111] border-[#C69A43] font-semibold'
                  : 'bg-white border-[#EAE7E1] hover:border-[#C69A43]'
              }`}
            >
              {st}
            </button>
          ))}
          <select
            aria-label="Filter by star rating"
            value={ratingFilter}
            onChange={(e) => setRatingFilter(e.target.value)}
            className={`${INPUT_CLS} w-auto text-xs`}
          >
            <option value="All">All Stars</option>
            <option value="5">5 Stars</option>
            <option value="4">4 Stars</option>
            <option value="3">3 Stars</option>
            <option value="2">2 Stars</option>
            <option value="1">1 Star</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className={`${CARD_CLS} p-12 text-center text-sm text-[#111111]/60`}>
          No customer reviews match the selected filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((rev) => {
            const st: ReviewStatus = rev.status || 'Approved';
            return (
              <div key={rev.id} className={`${CARD_CLS} p-5 space-y-3`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-0.5 text-[#C69A43]">
                        {Array.from({ length: rev.rating }).map((_, idx) => (
                          <Star key={idx} className="w-3.5 h-3.5 fill-[#C69A43]" />
                        ))}
                      </div>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                          st === 'Approved'
                            ? 'border-emerald-300 text-emerald-700'
                            : st === 'Pending'
                              ? 'border-amber-300 text-amber-700'
                              : 'border-red-300 text-red-700'
                        }`}
                      >
                        {st}
                      </span>
                    </div>
                    <p className="font-medium text-sm mt-1">
                      {rev.customerName} · {rev.city}
                    </p>
                    <p className="text-xs text-[#9E741E] font-medium">
                      {rev.productName}
                      {rev.fitFeedback && ` · Fit: ${rev.fitFeedback}`}
                    </p>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setDeletingRev(rev)}
                      aria-label="Delete review"
                      className="p-1.5 text-[#111111]/40 hover:text-red-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <p className="text-xs text-[#111111]/80 leading-relaxed">
                  {rev.comment}
                </p>

                {rev.photoUrl && (
                  <img
                    src={rev.photoUrl}
                    alt={`Review by ${rev.customerName}`}
                    referrerPolicy="no-referrer"
                    className="w-20 h-24 object-cover border border-[#EAE7E1] rounded"
                  />
                )}

                {canPublish && (
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {(['Approved', 'Pending', 'Hidden', 'Rejected'] as ReviewStatus[]).map((btnSt) => (
                      <button
                        key={btnSt}
                        type="button"
                        disabled={st === btnSt}
                        onClick={() => handleModerate(rev, btnSt)}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors ${
                          st === btnSt
                            ? 'bg-[#111111] text-[#C69A43] border-[#111111] opacity-65'
                            : 'border-[#EAE7E1] hover:border-[#C69A43]'
                        }`}
                      >
                        {btnSt}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between text-[11px] text-[#111111]/55 pt-2 border-t border-[#EAE7E1]">
                  <span>
                    {rev.verifiedPurchase ? (
                      <span className="inline-flex items-center gap-1 text-[#9E741E] font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Verified Buyer
                      </span>
                    ) : (
                      'Public Review'
                    )}
                    {rev.moderatedBy && ` · Moderated by ${rev.moderatedBy}`}
                  </span>
                  <span>{formatShortDate(rev.createdAt)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {deletingRev && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => !deleteBusy && setDeletingRev(null)}
        >
          <div className={`${CARD_CLS} max-w-md w-full p-6 space-y-4`} onClick={(e) => e.stopPropagation()}>
            <h3 className="font-serif text-2xl font-semibold">Delete Customer Review</h3>
            <p className="text-sm text-[#111111]/80">
              Permanently remove the {deletingRev.rating}-star review by <strong>{deletingRev.customerName}</strong> for{' '}
              <strong>{deletingRev.productName}</strong>?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setDeletingRev(null)}
                className="px-4 py-2 rounded-lg border border-[#EAE7E1] text-xs disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={executeDelete}
                className="px-5 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {deleteBusy ? 'DELETING...' : 'DELETE REVIEW'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 6. ENTERPRISE ANALYTICS & REPORTS TAB (REAL DB COGS, PROFIT, COUPONS, REFUNDS)
// ============================================================================
interface EnterpriseReportsPayload {
  summary: {
    totalOrders: number;
    validOrdersCount: number;
    grossSales: number;
    productSavings: number;
    couponDiscounts: number;
    totalDiscounts: number;
    shippingCollected: number;
    netSales: number;
    refundedCount: number;
    refundedAmount: number;
    cancelledCount: number;
    cancelledAmount: number;
    totalUnits: number;
    costTrackedUnits: number;
    costTotal: number | null;
    costTrackedRevenue: number;
    grossProfit: number | null;
    profitCoveragePct: number;
    averageOrderValue: number;
  };
  timeSeries: { label: string; orders: number; units: number; revenue: number; discounts: number; shipping: number }[];
  byProduct: {
    productId: string;
    name: string;
    sku: string;
    category: string;
    unitsSold: number;
    revenue: number;
    costTotal: number;
    hasCost: boolean;
    profit: number | null;
  }[];
  byCategory: { category: string; ordersCount: number; unitsSold: number; revenue: number; percentage: number }[];
  byCustomer: { key: string; name: string; phone: string; email: string; city: string; ordersCount: number; totalSpent: number; averageOrder: number }[];
  inventoryReport: {
    totalSkus: number;
    totalUnits: number;
    retailValuation: number;
    costValuation: number | null;
    costTrackedSkus: number;
    lowStock: { id: string; sku: string; name: string; stockQuantity: number; lowStockThreshold: number }[];
    outOfStock: { id: string; sku: string; name: string }[];
  };
  cancelledAndRefunded: {
    id: string;
    orderNumber: string;
    customerName: string;
    customerPhone: string;
    city: string;
    status: string;
    paymentStatus: string;
    totalAmount: number;
    updatedAt: string;
  }[];
  couponPerformance: {
    id: string;
    code: string;
    discountType: string;
    discountValue: number;
    maxDiscountAmount: number | null;
    usedCount: number;
    totalDiscountGiven: number;
    attributedRevenue: number;
    isActive: boolean;
  }[];
}

type ReportPreset = 'all' | 'today' | 'yesterday' | '7d' | '30d' | 'this_month' | 'last_month' | 'custom';
type ReportSubView =
  | 'sales_summary'
  | 'by_product'
  | 'by_category'
  | 'by_customer'
  | 'inventory'
  | 'refunds'
  | 'coupons';

export function AdminReportsTab({
  period,
  setPeriod,
  startDate,
  setStartDate,
  endDate,
  setEndDate,
  orders,
  onNotify,
}: {
  period: string;
  setPeriod: (p: string) => void;
  startDate: string;
  setStartDate: (d: string) => void;
  endDate: string;
  setEndDate: (d: string) => void;
  salesSeries?: { label: string; revenue: number; orders: number }[];
  bestSelling?: { productId: string; name: string; sku: string; unitsSold: number; revenue: number }[];
  topCategories?: { category: string; unitsSold: number; revenue: number }[];
  orders: Order[];
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [preset, setPreset] = useState<ReportPreset>('all');
  const [subView, setSubView] = useState<ReportSubView>('sales_summary');
  const [report, setReport] = useState<EnterpriseReportsPayload | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const loadReport = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set('period', period || 'monthly');
        params.set('preset', preset);
        if (preset === 'custom') {
          if (startDate) params.set('startDate', startDate);
          if (endDate) params.set('endDate', endDate);
        }
        const data = await apiRequest<EnterpriseReportsPayload>(
          `/api/admin/reports?${params.toString()}`,
          { authMode: 'admin' },
        );
        if (active) setReport(data);
      } catch (err: unknown) {
        if (active && onNotify) {
          onNotify((err as Error).message || 'Unable to generate analytics report.', 'error');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadReport();
    return () => {
      active = false;
    };
  }, [period, preset, startDate, endDate, onNotify]);

  const exportCsv = () => {
    if (subView === 'by_product' && report) {
      downloadCsv(
        `ehsan-product-performance-${new Date().toISOString().slice(0, 10)}.csv`,
        ['Product', 'SKU', 'Category', 'UnitsSold', 'RevenuePKR', 'CostTotalPKR', 'GrossProfitPKR'],
        report.byProduct.map((p) => [
          p.name,
          p.sku,
          p.category,
          p.unitsSold,
          p.revenue,
          p.hasCost ? p.costTotal : '',
          p.profit !== null ? p.profit : '',
        ]),
      );
      return;
    }
    if (subView === 'by_customer' && report) {
      downloadCsv(
        `ehsan-customer-sales-${new Date().toISOString().slice(0, 10)}.csv`,
        ['Customer', 'Phone', 'Email', 'City', 'Orders', 'TotalSpentPKR', 'AverageOrderPKR'],
        report.byCustomer.map((c) => [
          c.name,
          c.phone,
          c.email,
          c.city,
          c.ordersCount,
          c.totalSpent,
          c.averageOrder,
        ]),
      );
      return;
    }
    downloadCsv(
      `ehsan-collection-sales-${new Date().toISOString().slice(0, 10)}.csv`,
      ['OrderNumber', 'Date', 'Customer', 'City', 'PaymentMethod', 'Status', 'TotalPKR'],
      orders.map((o) => [
        o.orderNumber,
        o.createdAt.slice(0, 10),
        o.customerName,
        o.city,
        o.paymentMethod,
        o.status,
        o.totalAmount,
      ]),
    );
  };

  const s = report?.summary;

  return (
    <div className="space-y-6">
      {/* Filter & Export Controls */}
      <div className={`${CARD_CLS} p-5 space-y-4 print:hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'All Time' },
                { id: 'today', label: 'Today' },
                { id: 'yesterday', label: 'Yesterday' },
                { id: '7d', label: 'Last 7 Days' },
                { id: '30d', label: 'Last 30 Days' },
                { id: 'this_month', label: 'This Month' },
                { id: 'last_month', label: 'Last Month' },
                { id: 'custom', label: 'Custom Dates' },
              ] as { id: ReportPreset; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPreset(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  preset === item.id
                    ? 'bg-[#C69A43] text-[#111111] border-[#C69A43] font-semibold'
                    : 'bg-white border-[#EAE7E1] text-[#111111]/75 hover:border-[#C69A43]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 border border-[#EAE7E1] hover:border-[#C69A43] bg-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" /> Print Report
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="px-4 py-2 bg-[#111111] hover:bg-[#222222] text-[#C69A43] rounded-lg text-xs font-semibold inline-flex items-center gap-2"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-4 pt-2 border-t border-[#EAE7E1]">
          <div>
            <label className="block text-xs font-medium text-[#111111]/70 mb-1">Granularity</label>
            <div className="inline-flex rounded-lg overflow-hidden border border-[#EAE7E1]">
              {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`px-3.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                    period === p ? 'bg-[#111111] text-[#C69A43]' : 'bg-white hover:bg-[#F8F5EF]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {preset === 'custom' && (
            <>
              <div>
                <label className="block text-xs font-medium mb-1">From Date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className={`${INPUT_CLS} text-xs`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">To Date</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className={`${INPUT_CLS} text-xs`}
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Real Database Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`${CARD_CLS} p-5`}>
          <p className="text-[11px] uppercase tracking-wider font-semibold text-[#111111]/55">Net Sales</p>
          <p className="text-2xl font-bold text-[#111111] mt-1 tabular-nums">
            {s ? formatPKR(s.netSales) : '—'}
          </p>
          <p className="text-[11px] text-[#9E741E] mt-1">
            {s ? `${s.validOrdersCount} fulfilled/active orders · Avg ${formatPKR(s.averageOrderValue)}` : ''}
          </p>
        </div>

        <div className={`${CARD_CLS} p-5`}>
          <p className="text-[11px] uppercase tracking-wider font-semibold text-[#111111]/55">
            Gross Sales &amp; Discounts
          </p>
          <p className="text-2xl font-bold text-[#111111] mt-1 tabular-nums">
            {s ? formatPKR(s.grossSales) : '—'}
          </p>
          <p className="text-[11px] text-[#111111]/65 mt-1">
            {s
              ? `Discounts: ${formatPKR(s.totalDiscounts)} (Coupons ${formatPKR(s.couponDiscounts)})`
              : ''}
          </p>
        </div>

        <div className={`${CARD_CLS} p-5`}>
          <p className="text-[11px] uppercase tracking-wider font-semibold text-[#111111]/55">
            Real Gross Profit
          </p>
          <p className="text-2xl font-bold text-[#111111] mt-1 tabular-nums">
            {s && s.grossProfit !== null ? formatPKR(s.grossProfit) : 'Cost Needed'}
          </p>
          <p className="text-[11px] text-[#111111]/65 mt-1">
            {s && s.costTrackedUnits > 0
              ? `Tracked on ${s.profitCoveragePct}% of sold units (${s.costTrackedUnits}/${s.totalUnits})`
              : 'Set Cost Price on products to compute margin'}
          </p>
        </div>

        <div className={`${CARD_CLS} p-5`}>
          <p className="text-[11px] uppercase tracking-wider font-semibold text-[#111111]/55">
            Refunded &amp; Cancelled
          </p>
          <p className="text-2xl font-bold text-rose-700 mt-1 tabular-nums">
            {s ? formatPKR(s.refundedAmount + s.cancelledAmount) : '—'}
          </p>
          <p className="text-[11px] text-[#111111]/65 mt-1">
            {s ? `${s.refundedCount} refunded · ${s.cancelledCount} cancelled · Shipping ${formatPKR(s.shippingCollected)}` : ''}
          </p>
        </div>
      </div>

      {/* Report Sub-View Tabs */}
      <div className="flex flex-wrap gap-1.5 print:hidden">
        {(
          [
            { id: 'sales_summary', label: 'Sales Summary' },
            { id: 'by_product', label: 'By Product' },
            { id: 'by_category', label: 'By Category' },
            { id: 'by_customer', label: 'By Customer' },
            { id: 'inventory', label: 'Inventory Valuation' },
            { id: 'refunds', label: 'Cancelled & Refunds' },
            { id: 'coupons', label: 'Coupons' },
          ] as { id: ReportSubView; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubView(tab.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
              subView === tab.id
                ? 'bg-[#111111] text-[#C69A43] border-[#111111] font-semibold'
                : 'bg-white border-[#EAE7E1] text-[#111111]/75 hover:border-[#C69A43]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading && !report ? (
        <div className={`${CARD_CLS} p-10 text-center text-xs text-[#111111]/60`}>
          Generating real database report...
        </div>
      ) : (
        report && (
          <>
            {subView === 'sales_summary' && (
              <div className={`${CARD_CLS} overflow-x-auto`}>
                <div className="px-5 py-4 border-b border-[#EAE7E1]">
                  <h3 className="font-serif text-xl font-semibold">Revenue Timeline ({period})</h3>
                </div>
                <table className="w-full text-left text-sm">
                  <thead className={TH_CLS}>
                    <tr>
                      <th className="py-3 px-4">Period</th>
                      <th className="py-3 px-4 text-right">Orders</th>
                      <th className="py-3 px-4 text-right">Units</th>
                      <th className="py-3 px-4 text-right">Discounts</th>
                      <th className="py-3 px-4 text-right">Shipping</th>
                      <th className="py-3 px-4 text-right">Net Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAE7E1]">
                    {report.timeSeries.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-xs text-[#111111]/55">
                          No revenue entries recorded for this period.
                        </td>
                      </tr>
                    ) : (
                      report.timeSeries.map((row) => (
                        <tr key={row.label} className="hover:bg-[#F8F5EF]/60">
                          <td className="py-2.5 px-4 font-mono text-xs">{row.label}</td>
                          <td className="py-2.5 px-4 text-right tabular-nums">{row.orders}</td>
                          <td className="py-2.5 px-4 text-right tabular-nums">{row.units}</td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-[#111111]/70">
                            {formatPKR(row.discounts)}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-[#111111]/70">
                            {formatPKR(row.shipping)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-semibold text-[#9E741E] tabular-nums">
                            {formatPKR(row.revenue)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {subView === 'by_product' && (
              <div className={`${CARD_CLS} overflow-x-auto`}>
                <div className="px-5 py-4 border-b border-[#EAE7E1]">
                  <h3 className="font-serif text-xl font-semibold">Sales &amp; Margin by Product</h3>
                </div>
                <table className="w-full text-left text-sm">
                  <thead className={TH_CLS}>
                    <tr>
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4 text-right">Units Sold</th>
                      <th className="py-3 px-4 text-right">Revenue</th>
                      <th className="py-3 px-4 text-right">COGS</th>
                      <th className="py-3 px-4 text-right">Gross Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAE7E1]">
                    {report.byProduct.map((p) => (
                      <tr key={p.productId} className="hover:bg-[#F8F5EF]/60">
                        <td className="py-2.5 px-4">
                          <span className="font-medium block">{p.name}</span>
                          <span className="font-mono text-[11px] text-[#111111]/55">{p.sku}</span>
                        </td>
                        <td className="py-2.5 px-4 text-xs">{p.category}</td>
                        <td className="py-2.5 px-4 text-right tabular-nums">{p.unitsSold}</td>
                        <td className="py-2.5 px-4 text-right font-semibold tabular-nums">
                          {formatPKR(p.revenue)}
                        </td>
                        <td className="py-2.5 px-4 text-right text-xs tabular-nums">
                          {p.hasCost ? formatPKR(p.costTotal) : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-semibold text-[#9E741E] tabular-nums">
                          {p.profit !== null ? formatPKR(p.profit) : 'Cost not set'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {subView === 'by_category' && (
              <div className={`${CARD_CLS} overflow-x-auto`}>
                <div className="px-5 py-4 border-b border-[#EAE7E1]">
                  <h3 className="font-serif text-xl font-semibold">Category Revenue Breakdown</h3>
                </div>
                <table className="w-full text-left text-sm">
                  <thead className={TH_CLS}>
                    <tr>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4 text-right">Orders</th>
                      <th className="py-3 px-4 text-right">Units Sold</th>
                      <th className="py-3 px-4 text-right">Share</th>
                      <th className="py-3 px-4 text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAE7E1]">
                    {report.byCategory.map((c) => (
                      <tr key={c.category} className="hover:bg-[#F8F5EF]/60">
                        <td className="py-2.5 px-4 font-medium">{c.category}</td>
                        <td className="py-2.5 px-4 text-right tabular-nums">{c.ordersCount}</td>
                        <td className="py-2.5 px-4 text-right tabular-nums">{c.unitsSold}</td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                          {c.percentage}%
                        </td>
                        <td className="py-2.5 px-4 text-right font-semibold text-[#9E741E] tabular-nums">
                          {formatPKR(c.revenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {subView === 'by_customer' && (
              <div className={`${CARD_CLS} overflow-x-auto`}>
                <div className="px-5 py-4 border-b border-[#EAE7E1]">
                  <h3 className="font-serif text-xl font-semibold">Top Customers in Range</h3>
                </div>
                <table className="w-full text-left text-sm">
                  <thead className={TH_CLS}>
                    <tr>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">City</th>
                      <th className="py-3 px-4 text-right">Orders</th>
                      <th className="py-3 px-4 text-right">Avg Order</th>
                      <th className="py-3 px-4 text-right">Total Spent</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAE7E1]">
                    {report.byCustomer.map((c) => (
                      <tr key={c.key} className="hover:bg-[#F8F5EF]/60">
                        <td className="py-2.5 px-4">
                          <span className="font-medium block">{c.name}</span>
                          <span className="text-[11px] text-[#111111]/55 font-mono">{c.phone}</span>
                        </td>
                        <td className="py-2.5 px-4 text-xs">{c.city}</td>
                        <td className="py-2.5 px-4 text-right tabular-nums">{c.ordersCount}</td>
                        <td className="py-2.5 px-4 text-right tabular-nums">
                          {formatPKR(c.averageOrder)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-semibold text-[#9E741E] tabular-nums">
                          {formatPKR(c.totalSpent)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {subView === 'inventory' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div className={`${CARD_CLS} p-4`}>
                    <p className="text-[11px] uppercase text-[#111111]/55 font-semibold">Total SKUs</p>
                    <p className="text-xl font-bold mt-1">{report.inventoryReport.totalSkus}</p>
                  </div>
                  <div className={`${CARD_CLS} p-4`}>
                    <p className="text-[11px] uppercase text-[#111111]/55 font-semibold">Units on Hand</p>
                    <p className="text-xl font-bold mt-1">{report.inventoryReport.totalUnits}</p>
                  </div>
                  <div className={`${CARD_CLS} p-4`}>
                    <p className="text-[11px] uppercase text-[#111111]/55 font-semibold">Retail Stock Value</p>
                    <p className="text-xl font-bold text-[#9E741E] mt-1">
                      {formatPKR(report.inventoryReport.retailValuation)}
                    </p>
                  </div>
                  <div className={`${CARD_CLS} p-4`}>
                    <p className="text-[11px] uppercase text-[#111111]/55 font-semibold">Cost Stock Value</p>
                    <p className="text-xl font-bold mt-1">
                      {report.inventoryReport.costValuation !== null
                        ? formatPKR(report.inventoryReport.costValuation)
                        : 'Cost Not Set'}
                    </p>
                  </div>
                </div>
                <div className={`${CARD_CLS} p-5`}>
                  <h4 className="font-serif text-lg font-semibold mb-3">
                    Low Stock Alerts ({report.inventoryReport.lowStock.length}) &amp; Out of Stock (
                    {report.inventoryReport.outOfStock.length})
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {report.inventoryReport.lowStock.map((item) => (
                      <div key={item.id} className={`${SUBCARD_CLS} p-3 flex justify-between`}>
                        <span>
                          <strong>{item.name}</strong> ({item.sku})
                        </span>
                        <span className="font-semibold text-amber-700">
                          {item.stockQuantity} / min {item.lowStockThreshold}
                        </span>
                      </div>
                    ))}
                    {report.inventoryReport.outOfStock.map((item) => (
                      <div key={item.id} className={`${SUBCARD_CLS} p-3 flex justify-between border-red-200`}>
                        <span>
                          <strong>{item.name}</strong> ({item.sku})
                        </span>
                        <span className="font-semibold text-red-700">0 units</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {subView === 'refunds' && (
              <div className={`${CARD_CLS} overflow-x-auto`}>
                <div className="px-5 py-4 border-b border-[#EAE7E1]">
                  <h3 className="font-serif text-xl font-semibold">Cancelled, Returned &amp; Refunded Orders</h3>
                </div>
                <table className="w-full text-left text-sm">
                  <thead className={TH_CLS}>
                    <tr>
                      <th className="py-3 px-4">Order #</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Order Status</th>
                      <th className="py-3 px-4">Payment Status</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAE7E1]">
                    {report.cancelledAndRefunded.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-xs text-[#111111]/55">
                          No cancelled, returned, or refunded orders in this range.
                        </td>
                      </tr>
                    ) : (
                      report.cancelledAndRefunded.map((o) => (
                        <tr key={o.id} className="hover:bg-[#F8F5EF]/60">
                          <td className="py-2.5 px-4 font-mono text-xs font-semibold">{o.orderNumber}</td>
                          <td className="py-2.5 px-4 text-xs">
                            {o.customerName} ({o.city})
                          </td>
                          <td className="py-2.5 px-4 text-xs">{o.status}</td>
                          <td className="py-2.5 px-4 font-mono text-xs">{o.paymentStatus}</td>
                          <td className="py-2.5 px-4 text-right font-semibold text-rose-700 tabular-nums">
                            {formatPKR(o.totalAmount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {subView === 'coupons' && (
              <div className={`${CARD_CLS} overflow-x-auto`}>
                <div className="px-5 py-4 border-b border-[#EAE7E1]">
                  <h3 className="font-serif text-xl font-semibold">Coupon Redemption Performance</h3>
                </div>
                <table className="w-full text-left text-sm">
                  <thead className={TH_CLS}>
                    <tr>
                      <th className="py-3 px-4">Code</th>
                      <th className="py-3 px-4">Discount Rule</th>
                      <th className="py-3 px-4 text-right">Uses</th>
                      <th className="py-3 px-4 text-right">Discounts Given</th>
                      <th className="py-3 px-4 text-right">Attributed Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAE7E1]">
                    {report.couponPerformance.map((cp) => (
                      <tr key={cp.id} className="hover:bg-[#F8F5EF]/60">
                        <td className="py-2.5 px-4 font-mono font-bold text-[#9E741E]">{cp.code}</td>
                        <td className="py-2.5 px-4 text-xs">
                          {cp.discountType === 'percentage' ? `${cp.discountValue}%` : formatPKR(cp.discountValue)}
                          {cp.maxDiscountAmount ? ` (Max ${formatPKR(cp.maxDiscountAmount)})` : ''}
                        </td>
                        <td className="py-2.5 px-4 text-right tabular-nums">{cp.usedCount}</td>
                        <td className="py-2.5 px-4 text-right tabular-nums">
                          {formatPKR(cp.totalDiscountGiven)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-semibold text-[#111111] tabular-nums">
                          {formatPKR(cp.attributedRevenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}

// ============================================================================
// 7. STORE SETTINGS, BRANDING, SHIPPING, PAYMENTS, FOOTER & POLICIES TAB
// ============================================================================
type SettingsSection =
  | 'general'
  | 'branding'
  | 'shipping'
  | 'payments'
  | 'footer'
  | 'faqs'
  | 'about'
  | 'legal'
  | 'admin_code';

const DEFAULT_BRAND_COLORS = {
  primary: '#1A1A1A',
  accent: '#C59B38',
  background: '#FFFFFF',
  surface: '#FAF8F3',
  text: '#1A1A1A',
};

const DEFAULT_TYPOGRAPHY = {
  headingFont: 'Cormorant Garamond',
  bodyFont: 'Plus Jakarta Sans',
};

const HEADING_FONT_OPTIONS = ['Cormorant Garamond', 'Playfair Display', 'Cinzel'];
const BODY_FONT_OPTIONS = ['Plus Jakarta Sans', 'Inter', 'Poppins'];

export function AdminSettingsTab({
  initialSettings,
  onRefresh,
  onNotify,
}: {
  initialSettings: StoreSettings;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [form, setForm] = useState<StoreSettings>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [uploadingBrandAsset, setUploadingBrandAsset] = useState<'logo' | 'favicon' | 'footerLogo' | 'about0' | 'about1' | null>(null);
  const [section, setSection] = useState<SettingsSection>('general');

  const [newCity, setNewCity] = useState('');
  const [deletingPaymentIdx, setDeletingPaymentIdx] = useState<number | null>(null);
  const [deletingFaqIdx, setDeletingFaqIdx] = useState<number | null>(null);

  const [newAdminCode, setNewAdminCode] = useState('');
  const [showAdminCode, setShowAdminCode] = useState(false);
  const [savingAdminCode, setSavingAdminCode] = useState(false);
  const [adminCodeSavedNotice, setAdminCodeSavedNotice] = useState('');

  useEffect(() => {
    setForm(initialSettings);
  }, [initialSettings]);

  const isDirty = useMemo(
    () => JSON.stringify(form) !== JSON.stringify(initialSettings),
    [form, initialSettings],
  );

  const brandColors = form.brandColors || DEFAULT_BRAND_COLORS;
  const typography = form.typography || DEFAULT_TYPOGRAPHY;
  const shippingCfg = form.shippingConfig || {
    deliveryCharges: form.deliveryCharges ?? 350,
    freeDeliveryThreshold: form.freeDeliveryThreshold ?? 5000,
    estimatedDeliveryDays: '3–5 Business Days',
    deliveryLocations: ['Lahore', 'Karachi', 'Islamabad', 'Rawalpindi'],
    codEnabled: true,
    enabledOrderStatuses: ORDER_STATUSES,
  };

  const handleResetToSaved = () => {
    setForm(initialSettings);
    setSavedNotice(false);
    setSaveError('');
    onNotify('Reverted unsaved edits back to last saved configuration.', 'info');
  };

  const handleCancelSectionEdits = () => {
    setForm(initialSettings);
    setSavedNotice(false);
    setSaveError('');
    setSection('general');
    onNotify('Cancelled edits and restored saved settings.', 'info');
  };

  const submitSettings = async () => {
    setSaving(true);
    setSavedNotice(false);
    setSaveError('');
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify(form),
      });
      await onRefresh();
      setSavedNotice(true);
      onNotify('Settings verified & saved permanently.');
    } catch (err: unknown) {
      const msg = (err as Error).message || 'Could not save store settings.';
      setSaveError(msg);
      onNotify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitSettings();
  };

  const handleBrandAssetUpload = async (
    target: 'logo' | 'favicon' | 'footerLogo' | 'about0' | 'about1',
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBrandAsset(target);
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await apiRequest<{ url: string }>('/api/admin/upload', {
        method: 'POST',
        authMode: 'admin',
        body: JSON.stringify({
          dataUrl,
          category: target.startsWith('about') ? 'banner' : 'logo',
          alt: `${form.storeName} ${target}`,
        }),
      });
      if (target === 'logo') {
        setForm({ ...form, logoUrl: res.url });
      } else if (target === 'favicon') {
        setForm({ ...form, faviconUrl: res.url });
      } else if (target === 'footerLogo') {
        setForm({ ...form, footerContent: { ...form.footerContent, logoUrl: res.url } });
      } else if (target === 'about0' || target === 'about1') {
        const idx = target === 'about0' ? 0 : 1;
        const nextImgs = [...(form.aboutContent.brandImages || ['', ''])];
        nextImgs[idx] = res.url;
        setForm({ ...form, aboutContent: { ...form.aboutContent, brandImages: nextImgs } });
      }
      onNotify('Asset uploaded. Click Save Changes to apply live.');
    } catch (err: unknown) {
      onNotify((err as Error).message || 'Upload failed.', 'error');
    } finally {
      setUploadingBrandAsset(null);
      e.target.value = '';
    }
  };

  const handleSaveAdminPanelCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newAdminCode.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').trim();
    if (trimmed.length < 4) {
      onNotify('Admin Panel Code must be at least 4 characters.', 'error');
      return;
    }
    setSavingAdminCode(true);
    setAdminCodeSavedNotice('');
    try {
      const res = await apiRequest<{ updated: boolean; token?: string; message: string }>(
        '/api/admin/settings/admin-code',
        {
          method: 'PUT',
          authMode: 'admin',
          body: JSON.stringify({ newAccessCode: trimmed }),
        },
      );
      if (res.token) {
        setAdminToken(res.token);
      }
      setNewAdminCode('');
      setAdminCodeSavedNotice('Admin Panel Code updated! Use this new code on your next login.');
      onNotify(res.message || 'Admin Panel Code updated successfully.');
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message || 'Could not update Admin Panel Code.', 'error');
    } finally {
      setSavingAdminCode(false);
    }
  };

  const addDeliveryLocation = () => {
    const city = newCity.trim();
    if (!city) return;
    if (shippingCfg.deliveryLocations.some((c) => c.toLowerCase() === city.toLowerCase())) {
      setNewCity('');
      return;
    }
    setForm({
      ...form,
      shippingConfig: {
        ...shippingCfg,
        deliveryLocations: [...shippingCfg.deliveryLocations, city],
      },
    });
    setNewCity('');
  };

  const addPaymentMethod = () => {
    const nextOption: ManualPaymentOption = {
      id: `pay-${Date.now()}`,
      method: 'BANK_TRANSFER',
      name: 'New Payment Method',
      accountTitle: form.storeName || 'EHSAN COLLECTION',
      accountNumber: '',
      bankName: '',
      instructions: 'Send payment screenshot on WhatsApp after placing order.',
      enabled: true,
    };
    setForm({
      ...form,
      manualPaymentOptions: [...form.manualPaymentOptions, nextOption],
    });
  };

  const renderFooterLinkListEditor = (listKey: 'quickLinks' | 'infoLinks', title: string) => {
    const links: FooterLinkItem[] = form.footerContent[listKey] || [];
    const setLinks = (next: FooterLinkItem[]) =>
      setForm({
        ...form,
        footerContent: { ...form.footerContent, [listKey]: next },
      });

    const moveLink = (idx: number, dir: -1 | 1) => {
      const target = idx + dir;
      if (target < 0 || target >= links.length) return;
      const copy = [...links];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      setLinks(copy);
    };

    return (
      <div className={`${SUBCARD_CLS} p-4 space-y-3`}>
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#9E741E]">{title}</span>
          <button
            type="button"
            onClick={() =>
              setLinks([...links, { id: `fl-${Date.now()}`, label: 'New Link', to: '/shop', enabled: true }])
            }
            className="px-2.5 py-1 rounded bg-[#111111] text-[#C69A43] text-[11px] font-semibold inline-flex items-center gap-1"
          >
            <Plus className="w-3 h-3" /> Add Link
          </button>
        </div>
        {links.length === 0 ? (
          <p className="text-xs text-[#111111]/60 py-2">No links configured in this column.</p>
        ) : (
          <div className="space-y-2">
            {links.map((lk, idx) => (
              <div key={lk.id} className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-lg border border-[#EAE7E1]">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveLink(idx, -1)}
                  className="p-1 rounded border border-[#EAE7E1] disabled:opacity-30"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === links.length - 1}
                  onClick={() => moveLink(idx, 1)}
                  className="p-1 rounded border border-[#EAE7E1] disabled:opacity-30"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <input
                  type="text"
                  value={lk.label}
                  onChange={(e) => {
                    const next = [...links];
                    next[idx] = { ...lk, label: e.target.value };
                    setLinks(next);
                  }}
                  placeholder="Label"
                  className={`${INPUT_CLS} text-xs flex-1 min-w-[120px]`}
                />
                <input
                  type="text"
                  value={lk.to}
                  onChange={(e) => {
                    const next = [...links];
                    next[idx] = { ...lk, to: e.target.value };
                    setLinks(next);
                  }}
                  placeholder="/route"
                  className={`${INPUT_CLS} text-xs font-mono flex-1 min-w-[120px]`}
                />
                <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lk.enabled}
                    onChange={(e) => {
                      const next = [...links];
                      next[idx] = { ...lk, enabled: e.target.checked };
                      setLinks(next);
                    }}
                    className="accent-[#111111]"
                  />
                  Visible
                </label>
                <button
                  type="button"
                  onClick={() => setLinks(links.filter((_, i) => i !== idx))}
                  className="p-1 text-red-600 hover:bg-red-50 rounded"
                  aria-label={`Remove footer link ${lk.label}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'general', label: 'General & Socials' },
            { id: 'branding', label: 'Logo, Colors & Typography' },
            { id: 'shipping', label: 'Shipping & Delivery' },
            { id: 'payments', label: 'Payment Methods' },
            { id: 'footer', label: 'Footer & Newsletter' },
            { id: 'faqs', label: 'Storefront FAQs' },
            { id: 'about', label: 'About Us Content' },
            { id: 'legal', label: 'Returns, Privacy & Terms' },
            { id: 'admin_code', label: 'Admin Panel Code' },
          ] as { id: SettingsSection; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              section === tab.id
                ? 'bg-[#C69A43] text-[#111111] border-[#C69A43] font-semibold'
                : 'bg-white border-[#EAE7E1] text-[#111111]/75 hover:border-[#C69A43]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {saveError && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {saveError}
          </span>
          <button
            type="button"
            disabled={saving}
            onClick={submitSettings}
            className="px-3 py-1 rounded bg-rose-700 text-white font-semibold shrink-0"
          >
            Retry Save
          </button>
        </div>
      )}

      {section === 'admin_code' ? (
        <form onSubmit={handleSaveAdminPanelCode} className={`${CARD_CLS} p-6 sm:p-8 max-w-xl space-y-5`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-serif text-xl font-semibold text-[#111111] flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#C69A43]" />
                Admin Panel Code
              </h3>
              <p className="text-xs text-[#6E5636] mt-1">
                Only this single code is required to unlock your Admin Dashboard. You can change it here anytime to any custom code you prefer.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAdminCode((v) => !v)}
              className="text-xs font-medium text-[#9E741E] hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              {showAdminCode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showAdminCode ? 'Hide' : 'Show'}
            </button>
          </div>

          {adminCodeSavedNotice && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{adminCodeSavedNotice}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="settings-admin-panel-code"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E5636] mb-1.5"
            >
              Admin Panel Code
            </label>
            <input
              id="settings-admin-panel-code"
              type={showAdminCode ? 'text' : 'password'}
              dir="ltr"
              autoComplete="new-password"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              minLength={4}
              value={newAdminCode}
              onChange={(e) => setNewAdminCode(e.target.value)}
              placeholder="Enter new custom Admin Panel Code"
              className={`${INPUT_CLS} font-mono`}
            />
            <p className="text-[11px] text-[#7D6B55] mt-1.5">
              Minimum 4 characters. Updating this code immediately replaces your previous Admin Panel Code.
            </p>
          </div>

          <button
            type="submit"
            disabled={savingAdminCode}
            className="px-6 py-3 rounded-xl bg-[#111111] hover:bg-[#222222] text-[#D4AF37] text-xs font-semibold tracking-wider inline-flex items-center gap-2 shadow-sm disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {savingAdminCode ? 'SAVING CODE...' : 'SAVE ADMIN PANEL CODE'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          {section === 'general' && (
            <>
              <div className={`${CARD_CLS} p-6 space-y-4`}>
                <h3 className="font-serif text-xl font-semibold">
                  Website Identity, Contact &amp; Address
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1">Website / Store Name</label>
                    <input
                      type="text"
                      value={form.storeName}
                      onChange={(e) => setForm({ ...form, storeName: e.target.value })}
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Brand Slogan / Tagline</label>
                    <input
                      type="text"
                      value={form.slogan}
                      onChange={(e) => setForm({ ...form, slogan: e.target.value })}
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Contact Email</label>
                    <input
                      type="email"
                      value={form.contactEmail}
                      onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Contact Phone</label>
                    <input
                      type="text"
                      value={form.contactPhone}
                      onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">WhatsApp Number</label>
                    <input
                      type="text"
                      value={form.whatsappNumber}
                      onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
                      className={`${INPUT_CLS} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Store Currency</label>
                    <input
                      type="text"
                      value={form.currency}
                      onChange={(e) => setForm({ ...form, currency: e.target.value })}
                      className={INPUT_CLS}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Store Physical Address</label>
                  <input
                    type="text"
                    value={form.storeAddress}
                    onChange={(e) => setForm({ ...form, storeAddress: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Website Description</label>
                  <textarea
                    rows={2}
                    value={form.storeDescription}
                    onChange={(e) => setForm({ ...form, storeDescription: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
              </div>

              <div className={`${CARD_CLS} p-6 space-y-4`}>
                <h3 className="font-serif text-xl font-semibold">Social Media Links</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {(
                    [
                      { key: 'facebook', label: 'Facebook URL' },
                      { key: 'instagram', label: 'Instagram URL' },
                      { key: 'tiktok', label: 'TikTok URL' },
                      { key: 'youtube', label: 'YouTube URL' },
                    ] as const
                  ).map((soc) => (
                    <div key={soc.key}>
                      <label className="block text-xs font-medium mb-1">{soc.label}</label>
                      <input
                        type="url"
                        value={form.socialLinks[soc.key]}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            socialLinks: { ...form.socialLinks, [soc.key]: e.target.value },
                          })
                        }
                        placeholder="https://..."
                        className={INPUT_CLS}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {section === 'branding' && (
            <div className="space-y-6">
              <div className={`${CARD_CLS} p-6 space-y-5`}>
                <div>
                  <h3 className="font-serif text-xl font-semibold">Brand Logo &amp; Browser Favicon</h3>
                  <p className="text-xs text-[#111111]/60 mt-0.5">
                    Customize the header emblem and browser tab icon across the live website.
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className={`${SUBCARD_CLS} p-4 space-y-3`}>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#9E741E]">Storefront Logo</p>
                    <div className="h-20 bg-white rounded-lg border border-[#EAE7E1] flex items-center justify-center p-2">
                      <img
                        src={form.logoUrl || '/assets/aistudio/Ehsan_Collection_Luxury_Fashion_Logo_e4381714.png'}
                        alt="Store Logo Preview"
                        referrerPolicy="no-referrer"
                        className="max-h-16 w-auto object-contain"
                      />
                    </div>
                    <input
                      type="text"
                      value={form.logoUrl || ''}
                      onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                      placeholder="/assets/aistudio/..."
                      className={`${INPUT_CLS} text-xs`}
                    />
                    <label className="w-full py-2 rounded-lg bg-white border border-[#EAE7E1] hover:border-[#C69A43] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5 text-[#9E741E]" />
                      {uploadingBrandAsset === 'logo' ? 'Uploading Logo...' : 'Upload Logo File'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/svg+xml"
                        onChange={(e) => handleBrandAssetUpload('logo', e)}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className={`${SUBCARD_CLS} p-4 space-y-3`}>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#9E741E]">Browser Favicon</p>
                    <div className="h-20 bg-white rounded-lg border border-[#EAE7E1] flex items-center justify-center p-2">
                      <img
                        src={form.faviconUrl || form.logoUrl || '/assets/aistudio/Ehsan_Collection_Luxury_Fashion_Logo_e4381714.png'}
                        alt="Favicon Preview"
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 object-contain rounded"
                      />
                    </div>
                    <input
                      type="text"
                      value={form.faviconUrl || ''}
                      onChange={(e) => setForm({ ...form, faviconUrl: e.target.value })}
                      placeholder="/assets/aistudio/..."
                      className={`${INPUT_CLS} text-xs`}
                    />
                    <label className="w-full py-2 rounded-lg bg-white border border-[#EAE7E1] hover:border-[#C69A43] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5 text-[#9E741E]" />
                      {uploadingBrandAsset === 'favicon' ? 'Uploading Favicon...' : 'Upload Favicon Image'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/x-icon,image/svg+xml"
                        onChange={(e) => handleBrandAssetUpload('favicon', e)}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Brand Colors & Typography */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className={`${CARD_CLS} p-6 space-y-4`}>
                  <div className="flex items-center justify-between">
                    <h3 className="font-serif text-xl font-semibold flex items-center gap-2">
                      <Palette className="w-4 h-4 text-[#C69A43]" />
                      Brand Color Palette
                    </h3>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, brandColors: DEFAULT_BRAND_COLORS })}
                      className="text-xs font-medium text-[#9E741E] hover:underline"
                    >
                      Reset Defaults
                    </button>
                  </div>
                  <div className="space-y-3 text-xs">
                    {(
                      [
                        { key: 'primary', label: 'Primary / Charcoal Ink' },
                        { key: 'accent', label: 'Luxury Gold Accent' },
                        { key: 'background', label: 'Storefront Canvas Background' },
                        { key: 'surface', label: 'Editorial Card Surface' },
                        { key: 'text', label: 'Primary Body Text' },
                      ] as const
                    ).map((item) => (
                      <div key={item.key} className="flex items-center gap-2.5">
                        <input
                          type="color"
                          value={brandColors[item.key]}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              brandColors: { ...brandColors, [item.key]: e.target.value },
                            })
                          }
                          className="w-9 h-9 rounded border border-[#EAE7E1] cursor-pointer shrink-0"
                        />
                        <div className="flex-1">
                          <label className="block font-medium mb-0.5">{item.label}</label>
                          <input
                            type="text"
                            value={brandColors[item.key]}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                brandColors: { ...brandColors, [item.key]: e.target.value },
                              })
                            }
                            className={`${INPUT_CLS} font-mono text-xs`}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className={`${CARD_CLS} p-6 space-y-4`}>
                  <h3 className="font-serif text-xl font-semibold flex items-center gap-2">
                    <Type className="w-4 h-4 text-[#C69A43]" />
                    Storefront Typography
                  </h3>
                  <p className="text-xs text-[#111111]/60">
                    Choose display serif and clean body fonts applied globally across storefront headings and copy.
                  </p>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium mb-1">Display &amp; Heading Font</label>
                      <select
                        value={typography.headingFont}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            typography: { ...typography, headingFont: e.target.value },
                          })
                        }
                        className={INPUT_CLS}
                      >
                        {HEADING_FONT_OPTIONS.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Body &amp; UI Font</label>
                      <select
                        value={typography.bodyFont}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            typography: { ...typography, bodyFont: e.target.value },
                          })
                        }
                        className={INPUT_CLS}
                      >
                        {BODY_FONT_OPTIONS.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className={`${SUBCARD_CLS} p-4 space-y-1`}>
                      <p className="text-[10px] uppercase tracking-wider text-[#9E741E] font-semibold">
                        Live Type Preview
                      </p>
                      <p style={{ fontFamily: `'${typography.headingFont}', serif` }} className="text-xl font-semibold">
                        EHSAN COLLECTION — Haute Couture &amp; Craft
                      </p>
                      <p style={{ fontFamily: `'${typography.bodyFont}', sans-serif` }} className="text-xs text-[#111111]/75">
                        Handcrafted unstitched Giza cottons and formal tailoring delivered across Pakistan.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className={`${CARD_CLS} p-6 space-y-4`}>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-serif text-xl font-semibold">Website Maintenance Mode</h3>
                    <p className="text-xs text-[#111111]/60 mt-0.5">
                      When enabled, visitors see a luxury maintenance notice while the Admin Console remains accessible.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer bg-[#F8F5EF] px-3.5 py-2 rounded-lg border border-[#EAE7E1]">
                    <input
                      type="checkbox"
                      checked={Boolean(form.maintenanceMode)}
                      onChange={(e) => setForm({ ...form, maintenanceMode: e.target.checked })}
                      className="accent-[#111111]"
                    />
                    {form.maintenanceMode ? 'Maintenance Active' : 'Storefront Live'}
                  </label>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Custom Maintenance Banner Message</label>
                  <textarea
                    rows={2}
                    value={form.maintenanceMessage || ''}
                    onChange={(e) => setForm({ ...form, maintenanceMessage: e.target.value })}
                    placeholder="Our luxury boutique is undergoing scheduled curation updates and will reopen shortly."
                    className={INPUT_CLS}
                  />
                </div>
              </div>
            </div>
          )}

          {section === 'shipping' && (
            <div className="space-y-6">
              <div className={`${CARD_CLS} p-6 space-y-5`}>
                <h3 className="font-serif text-xl font-semibold flex items-center gap-2">
                  <Truck className="w-5 h-5 text-[#C69A43]" />
                  Delivery Charges, Threshold &amp; Transit Times
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1">Standard Delivery Fee ({form.currency || 'PKR'})</label>
                    <input
                      type="number"
                      min={0}
                      value={shippingCfg.deliveryCharges}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setForm({
                          ...form,
                          deliveryCharges: val,
                          shippingConfig: { ...shippingCfg, deliveryCharges: val },
                        });
                      }}
                      className={`${INPUT_CLS} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Free Delivery Threshold ({form.currency || 'PKR'})</label>
                    <input
                      type="number"
                      min={0}
                      value={shippingCfg.freeDeliveryThreshold}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setForm({
                          ...form,
                          freeDeliveryThreshold: val,
                          shippingConfig: { ...shippingCfg, freeDeliveryThreshold: val },
                        });
                      }}
                      className={`${INPUT_CLS} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Estimated Delivery Window</label>
                    <input
                      type="text"
                      value={shippingCfg.estimatedDeliveryDays}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          shippingConfig: { ...shippingCfg, estimatedDeliveryDays: e.target.value },
                        })
                      }
                      placeholder="3–5 Business Days"
                      className={INPUT_CLS}
                    />
                  </div>
                </div>

                {/* Delivery Cities */}
                <div className={`${SUBCARD_CLS} p-4 space-y-3`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold flex items-center gap-1.5 text-[#111111]">
                      <MapPin className="w-3.5 h-3.5 text-[#C69A43]" />
                      Supported Delivery Locations ({shippingCfg.deliveryLocations.length})
                    </span>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newCity}
                        onChange={(e) => setNewCity(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addDeliveryLocation();
                          }
                        }}
                        placeholder="Add city (e.g. Gujrat)"
                        className={`${INPUT_CLS} w-44 text-xs`}
                      />
                      <button
                        type="button"
                        onClick={addDeliveryLocation}
                        className="px-3 py-1.5 rounded-lg bg-[#111111] text-[#C69A43] text-xs font-semibold"
                      >
                        + Add City
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {shippingCfg.deliveryLocations.map((city) => (
                      <span
                        key={city}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#EAE7E1] text-xs font-medium"
                      >
                        {city}
                        <button
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              shippingConfig: {
                                ...shippingCfg,
                                deliveryLocations: shippingCfg.deliveryLocations.filter((c) => c !== city),
                              },
                            })
                          }
                          aria-label={`Remove ${city}`}
                          className="text-[#111111]/45 hover:text-red-700"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Order Status Settings */}
                <div>
                  <span className="block text-xs font-semibold mb-2">Active Order Workflow Statuses</span>
                  <div className="flex flex-wrap gap-2">
                    {ORDER_STATUSES.map((st) => {
                      const enabled = (shippingCfg.enabledOrderStatuses || ORDER_STATUSES).includes(st);
                      return (
                        <label
                          key={st}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer ${
                            enabled ? 'bg-[#F8F5EF] border-[#C69A43]' : 'bg-white border-[#EAE7E1] opacity-60'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={(e) => {
                              const cur = shippingCfg.enabledOrderStatuses || ORDER_STATUSES;
                              const next = e.target.checked
                                ? Array.from(new Set([...cur, st]))
                                : cur.filter((x) => x !== st);
                              setForm({
                                ...form,
                                shippingConfig: { ...shippingCfg, enabledOrderStatuses: next },
                              });
                            }}
                            className="accent-[#111111]"
                          />
                          {st}
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className={`${CARD_CLS} p-6 space-y-4`}>
                <h3 className="font-serif text-xl font-semibold">Shipping Policy Information</h3>
                {(
                  [
                    { key: 'orderProcessing', label: 'Order Processing' },
                    { key: 'shippingInformation', label: 'Shipping Information' },
                    { key: 'deliveryAreas', label: 'Delivery Areas' },
                    { key: 'estimatedDeliveryTime', label: 'Estimated Delivery Time' },
                    { key: 'trackingInformation', label: 'Tracking Information' },
                    { key: 'delayedOrders', label: 'Delayed Orders' },
                    { key: 'contactSupport', label: 'Contact Support' },
                  ] as const
                ).map((field) => (
                  <div key={field.key}>
                    <label className="block text-xs font-medium mb-1">{field.label}</label>
                    <textarea
                      rows={2}
                      value={form.shippingPolicy[field.key]}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          shippingPolicy: { ...form.shippingPolicy, [field.key]: e.target.value },
                        })
                      }
                      className={INPUT_CLS}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'payments' && (
            <div className="space-y-6">
              <div className={`${CARD_CLS} p-6 space-y-4`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-serif text-xl font-semibold flex items-center gap-2">
                      <CreditCard className="w-5 h-5 text-[#C69A43]" />
                      Checkout Payment Settings
                    </h3>
                    <p className="text-xs text-[#111111]/60 mt-0.5">
                      Control Cash on Delivery availability and manage Bank Transfers, Mobile Wallets, or Card checkout options.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addPaymentMethod}
                    className="px-4 py-2 rounded-xl bg-[#111111] text-[#C69A43] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Payment Method
                  </button>
                </div>

                <label className="flex items-center justify-between p-4 rounded-xl bg-[#F8F5EF] border border-[#EAE7E1] text-xs font-semibold cursor-pointer">
                  <span>Enable Cash on Delivery (COD) Nationwide at Checkout</span>
                  <input
                    type="checkbox"
                    checked={shippingCfg.codEnabled !== false}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        shippingConfig: { ...shippingCfg, codEnabled: e.target.checked },
                      })
                    }
                    className="accent-[#111111]"
                  />
                </label>

                {form.manualPaymentOptions.length === 0 ? (
                  <div className={`${SUBCARD_CLS} p-8 text-center text-xs text-[#111111]/60`}>
                    No additional payment gateways configured. Click &ldquo;Add Payment Method&rdquo; above if needed.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {form.manualPaymentOptions.map((opt, idx) => (
                      <div key={opt.id} className={`${SUBCARD_CLS} p-4 space-y-3`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-semibold">{opt.name || `Payment Option #${idx + 1}`}</span>
                          <div className="flex items-center gap-3">
                            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                              <input
                                type="checkbox"
                                checked={opt.enabled}
                                onChange={(e) => {
                                  const next = [...form.manualPaymentOptions];
                                  next[idx] = { ...opt, enabled: e.target.checked };
                                  setForm({ ...form, manualPaymentOptions: next });
                                }}
                                className="accent-[#111111]"
                              />
                              Enabled at Checkout
                            </label>
                            <button
                              type="button"
                              onClick={() => setDeletingPaymentIdx(idx)}
                              aria-label={`Delete ${opt.name}`}
                              className="p-1.5 rounded border border-[#EAE7E1] text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          <input
                            type="text"
                            value={opt.name}
                            onChange={(e) => {
                              const next = [...form.manualPaymentOptions];
                              next[idx] = { ...opt, name: e.target.value };
                              setForm({ ...form, manualPaymentOptions: next });
                            }}
                            placeholder="Display Name (e.g. Meezan Bank)"
                            className={`${INPUT_CLS} text-xs font-semibold`}
                          />
                          <select
                            value={opt.method}
                            onChange={(e) => {
                              const next = [...form.manualPaymentOptions];
                              next[idx] = {
                                ...opt,
                                method: e.target.value as ManualPaymentOption['method'],
                              };
                              setForm({ ...form, manualPaymentOptions: next });
                            }}
                            className={`${INPUT_CLS} text-xs`}
                          >
                            <option value="BANK_TRANSFER">Bank Transfer</option>
                            <option value="JAZZCASH_EASYPAISA">JazzCash / EasyPaisa</option>
                            <option value="CARD">Card / Online Gateway</option>
                          </select>
                          <input
                            type="text"
                            value={opt.bankName}
                            onChange={(e) => {
                              const next = [...form.manualPaymentOptions];
                              next[idx] = { ...opt, bankName: e.target.value };
                              setForm({ ...form, manualPaymentOptions: next });
                            }}
                            placeholder="Bank / Provider Name"
                            className={`${INPUT_CLS} text-xs`}
                          />
                          <input
                            type="text"
                            value={opt.accountTitle}
                            onChange={(e) => {
                              const next = [...form.manualPaymentOptions];
                              next[idx] = { ...opt, accountTitle: e.target.value };
                              setForm({ ...form, manualPaymentOptions: next });
                            }}
                            placeholder="Account Title"
                            className={`${INPUT_CLS} text-xs`}
                          />
                          <input
                            type="text"
                            value={opt.accountNumber}
                            onChange={(e) => {
                              const next = [...form.manualPaymentOptions];
                              next[idx] = { ...opt, accountNumber: e.target.value };
                              setForm({ ...form, manualPaymentOptions: next });
                            }}
                            placeholder="IBAN / Account / Gateway Note"
                            className={`${INPUT_CLS} text-xs font-mono sm:col-span-2`}
                          />
                        </div>
                        <input
                          type="text"
                          value={opt.instructions}
                          onChange={(e) => {
                            const next = [...form.manualPaymentOptions];
                            next[idx] = { ...opt, instructions: e.target.value };
                            setForm({ ...form, manualPaymentOptions: next });
                          }}
                          placeholder="Customer instructions at checkout..."
                          className={`${INPUT_CLS} text-xs`}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {section === 'footer' && (
            <div className="space-y-6">
              <div className={`${CARD_CLS} p-6 space-y-4`}>
                <h3 className="font-serif text-xl font-semibold">Footer Design, Logo &amp; Copy</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
                  <div className={`${SUBCARD_CLS} p-3 flex flex-col items-center gap-2`}>
                    <img
                      src={form.footerContent.logoUrl || form.logoUrl || '/assets/aistudio/Ehsan_Collection_Luxury_Fashion_Logo_e4381714.png'}
                      alt="Footer Logo Preview"
                      className="max-h-14 w-auto object-contain"
                    />
                    <label className="w-full py-1.5 rounded bg-white border border-[#EAE7E1] text-xs font-medium flex items-center justify-center gap-1 cursor-pointer">
                      <Upload className="w-3 h-3 text-[#9E741E]" />
                      {uploadingBrandAsset === 'footerLogo' ? 'Uploading...' : 'Upload Footer Logo'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/svg+xml"
                        onChange={(e) => handleBrandAssetUpload('footerLogo', e)}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <div className="md:col-span-2 space-y-3">
                    <div>
                      <label className="block text-xs font-medium mb-1">Footer Brand Blurb</label>
                      <textarea
                        rows={2}
                        value={form.footerContent.brandBlurb}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            footerContent: { ...form.footerContent, brandBlurb: e.target.value },
                          })
                        }
                        className={INPUT_CLS}
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium mb-1">Service Hours Text</label>
                        <input
                          type="text"
                          value={form.footerContent.serviceHours}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              footerContent: { ...form.footerContent, serviceHours: e.target.value },
                            })
                          }
                          className={INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Copyright Line</label>
                        <input
                          type="text"
                          value={form.footerContent.copyrightText}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              footerContent: { ...form.footerContent, copyrightText: e.target.value },
                            })
                          }
                          className={INPUT_CLS}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block text-xs font-medium mb-1">Footer Surface Background</label>
                    <input
                      type="text"
                      value={form.footerBackground || ''}
                      onChange={(e) => setForm({ ...form, footerBackground: e.target.value })}
                      placeholder="Default cream (#F5EFE2) or CSS color"
                      className={`${INPUT_CLS} font-mono text-xs`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Footer Layout Style</label>
                    <select
                      value={form.footerContent.footerDesign || 'editorial'}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          footerContent: {
                            ...form.footerContent,
                            footerDesign: e.target.value as 'editorial' | 'minimal',
                          },
                        })
                      }
                      className={INPUT_CLS}
                    >
                      <option value="editorial">Multi-Column Editorial</option>
                      <option value="minimal">Compact Minimal</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Footer Newsletter Section */}
              <div className={`${CARD_CLS} p-6 space-y-4`}>
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-serif text-xl font-semibold">Footer Newsletter Section</h3>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.footerContent.showNewsletter !== false}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          footerContent: { ...form.footerContent, showNewsletter: e.target.checked },
                        })
                      }
                      className="accent-[#111111]"
                    />
                    Visible in Footer
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1">Newsletter Heading</label>
                    <input
                      type="text"
                      value={form.footerContent.newsletterHeading || ''}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          footerContent: { ...form.footerContent, newsletterHeading: e.target.value },
                        })
                      }
                      placeholder="Newsletter"
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Newsletter Subtitle</label>
                    <input
                      type="text"
                      value={form.footerContent.newsletterSubtitle || ''}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          footerContent: { ...form.footerContent, newsletterSubtitle: e.target.value },
                        })
                      }
                      placeholder="Private collection releases, unstitched drops & invitations."
                      className={INPUT_CLS}
                    />
                  </div>
                </div>
              </div>

              {/* Quick Links & Info Links */}
              <div className={`${CARD_CLS} p-6 space-y-4`}>
                <h3 className="font-serif text-xl font-semibold">Footer Navigation Columns</h3>
                {renderFooterLinkListEditor('quickLinks', 'Quick Links Column')}
                {renderFooterLinkListEditor('infoLinks', 'Information & Policy Column')}
              </div>
            </div>
          )}

          {section === 'faqs' && (
            <div className={`${CARD_CLS} p-6 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-serif text-xl font-semibold">Frequently Asked Questions (FAQs)</h3>
                  <p className="text-xs text-[#111111]/60 mt-0.5">
                    Published directly to the public storefront FAQs page.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      faqItems: [
                        ...(form.faqItems || []),
                        { id: `faq-${Date.now()}`, question: '', answer: '' },
                      ],
                    })
                  }
                  className="px-4 py-2 rounded-lg bg-[#111111] text-[#C69A43] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Add FAQ Item
                </button>
              </div>

              {(form.faqItems || []).length === 0 ? (
                <div className={`${SUBCARD_CLS} p-8 text-center text-xs text-[#111111]/60`}>
                  No FAQs configured yet. Click &ldquo;Add FAQ Item&rdquo; above.
                </div>
              ) : (
                <div className="space-y-3">
                  {(form.faqItems || []).map((faq, idx) => (
                    <div key={faq.id || idx} className={`${SUBCARD_CLS} p-4 space-y-2.5`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9E741E]">
                          Question 0{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDeletingFaqIdx(idx)}
                          className="text-xs text-red-600 hover:underline inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove
                        </button>
                      </div>
                      <input
                        type="text"
                        value={faq.question}
                        onChange={(e) => {
                          const next = [...(form.faqItems || [])];
                          next[idx] = { ...faq, question: e.target.value };
                          setForm({ ...form, faqItems: next });
                        }}
                        placeholder="Question title..."
                        className={INPUT_CLS}
                      />
                      <textarea
                        rows={2}
                        value={faq.answer}
                        onChange={(e) => {
                          const next = [...(form.faqItems || [])];
                          next[idx] = { ...faq, answer: e.target.value };
                          setForm({ ...form, faqItems: next });
                        }}
                        placeholder="Detailed client-friendly answer..."
                        className={INPUT_CLS}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === 'about' && (
            <div className={`${CARD_CLS} p-6 space-y-4`}>
              <h3 className="font-serif text-xl font-semibold">About Us Page Content &amp; Imagery</h3>
              <div>
                <label className="block text-xs font-medium mb-1">Hero Heading</label>
                <input
                  type="text"
                  value={form.aboutContent.heading || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      aboutContent: { ...form.aboutContent, heading: e.target.value },
                    })
                  }
                  placeholder={form.slogan || 'Quality, Beauty & Trust.'}
                  className={INPUT_CLS}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(['about0', 'about1'] as const).map((key, idx) => (
                  <div key={key} className={`${SUBCARD_CLS} p-3 space-y-2`}>
                    <label className="block text-xs font-semibold">About Gallery Image #{idx + 1}</label>
                    <input
                      type="text"
                      value={form.aboutContent.brandImages?.[idx] || ''}
                      onChange={(e) => {
                        const next = [...(form.aboutContent.brandImages || ['', ''])];
                        next[idx] = e.target.value;
                        setForm({ ...form, aboutContent: { ...form.aboutContent, brandImages: next } });
                      }}
                      placeholder="/src/assets/images/..."
                      className={`${INPUT_CLS} text-xs font-mono`}
                    />
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-white border border-[#EAE7E1] text-xs font-medium cursor-pointer">
                      <Upload className="w-3 h-3" />
                      {uploadingBrandAsset === key ? 'Uploading...' : 'Upload Image'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => handleBrandAssetUpload(key, e)}
                        className="hidden"
                      />
                    </label>
                  </div>
                ))}
              </div>
              {(
                [
                  { key: 'brandIntroduction', label: 'Brand Introduction' },
                  { key: 'ourStory', label: 'Our Story' },
                  { key: 'ourMission', label: 'Our Mission' },
                  { key: 'ourVision', label: 'Our Vision' },
                  { key: 'commitmentToQuality', label: 'Commitment to Quality' },
                  { key: 'customerSatisfaction', label: 'Customer Satisfaction' },
                ] as const
              ).map((field) => (
                <div key={field.key}>
                  <label className="block text-xs font-medium mb-1">{field.label}</label>
                  <textarea
                    rows={3}
                    value={form.aboutContent[field.key]}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        aboutContent: { ...form.aboutContent, [field.key]: e.target.value },
                      })
                    }
                    className={INPUT_CLS}
                  />
                </div>
              ))}
            </div>
          )}

          {section === 'legal' && (
            <div className="space-y-6">
              <div className={`${CARD_CLS} p-6 space-y-4`}>
                <h3 className="font-serif text-xl font-semibold">Return &amp; Refund Policy Content</h3>
                {(
                  [
                    { key: 'returnEligibility', label: 'Return Eligibility' },
                    { key: 'exchangeConditions', label: 'Exchange Conditions' },
                    { key: 'damagedProducts', label: 'Damaged Products' },
                    { key: 'incorrectProducts', label: 'Incorrect Products' },
                    { key: 'returnRequestProcess', label: 'Return Request Process' },
                    { key: 'refundProcess', label: 'Refund Process' },
                    { key: 'nonReturnableItems', label: 'Non-Returnable Items' },
                    { key: 'customerSupport', label: 'Customer Support' },
                  ] as const
                ).map((field) => (
                  <div key={field.key}>
                    <label className="block text-xs font-medium mb-1">{field.label}</label>
                    <textarea
                      rows={2}
                      value={form.returnPolicy[field.key]}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          returnPolicy: { ...form.returnPolicy, [field.key]: e.target.value },
                        })
                      }
                      className={INPUT_CLS}
                    />
                  </div>
                ))}
              </div>

              <div className={`${CARD_CLS} p-6 space-y-4`}>
                <h3 className="font-serif text-xl font-semibold">Privacy Policy Content</h3>
                {(
                  [
                    { key: 'informationCollection', label: 'Customer Information Collection' },
                    { key: 'nameAndPhone', label: 'Name and Phone Number' },
                    { key: 'deliveryAddress', label: 'Delivery Address' },
                    { key: 'orderInformation', label: 'Order Information' },
                    { key: 'dataUsage', label: 'Data Usage' },
                    { key: 'dataProtection', label: 'Data Protection' },
                    { key: 'thirdPartyServices', label: 'Third-Party Services' },
                    { key: 'cookies', label: 'Cookies & Local Storage' },
                    { key: 'customerRights', label: 'Customer Privacy Rights' },
                    { key: 'contactInformation', label: 'Contact Information' },
                  ] as const
                ).map((field) => (
                  <div key={field.key}>
                    <label className="block text-xs font-medium mb-1">{field.label}</label>
                    <textarea
                      rows={2}
                      value={form.privacyPolicy[field.key]}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          privacyPolicy: { ...form.privacyPolicy, [field.key]: e.target.value },
                        })
                      }
                      className={INPUT_CLS}
                    />
                  </div>
                ))}
              </div>

              <div className={`${CARD_CLS} p-6 space-y-4`}>
                <h3 className="font-serif text-xl font-semibold">Terms &amp; Conditions Content</h3>
                {(
                  [
                    { key: 'websiteUsage', label: 'Website Usage' },
                    { key: 'productInformation', label: 'Product Information' },
                    { key: 'pricing', label: 'Pricing' },
                    { key: 'orders', label: 'Orders' },
                    { key: 'payments', label: 'Payments' },
                    { key: 'cashOnDelivery', label: 'Cash on Delivery' },
                    { key: 'cancellations', label: 'Cancellations' },
                    { key: 'productAvailability', label: 'Product Availability' },
                    { key: 'customerResponsibilities', label: 'Customer Responsibilities' },
                  ] as const
                ).map((field) => (
                  <div key={field.key}>
                    <label className="block text-xs font-medium mb-1">{field.label}</label>
                    <textarea
                      rows={2}
                      value={form.termsPolicy[field.key]}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          termsPolicy: { ...form.termsPolicy, [field.key]: e.target.value },
                        })
                      }
                      className={INPUT_CLS}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Save / Cancel / Reset Action Bar */}
          <div className={`${CARD_CLS} p-4 flex flex-wrap items-center justify-between gap-3`}>
            <div className="text-xs">
              {savedNotice && !isDirty ? (
                <span className="text-emerald-700 font-semibold inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Changes verified and saved to store database.
                </span>
              ) : isDirty ? (
                <span className="text-amber-700 font-medium">
                  You have unsaved changes in Store Settings.
                </span>
              ) : (
                <span className="text-[#111111]/60">All settings synchronized with storefront.</span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!isDirty || saving}
                onClick={handleCancelSectionEdits}
                className="px-4 py-2.5 rounded-lg border border-[#EAE7E1] text-xs font-medium disabled:opacity-40 hover:border-[#C69A43]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!isDirty || saving}
                onClick={handleResetToSaved}
                className="px-4 py-2.5 rounded-lg border border-[#EAE7E1] text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40 hover:border-[#C69A43]"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset to Saved Values
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 bg-[#111111] hover:bg-[#222222] text-[#C69A43] rounded-lg transition-colors text-xs font-semibold tracking-wider inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'SAVING SETTINGS...' : 'SAVE CHANGES'}
              </button>
            </div>
          </div>
        </form>
      )}

      {deletingPaymentIdx !== null && form.manualPaymentOptions[deletingPaymentIdx] && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setDeletingPaymentIdx(null)}
        >
          <div className={`${CARD_CLS} max-w-md w-full p-6 space-y-4`} onClick={(e) => e.stopPropagation()}>
            <h3 className="font-serif text-2xl font-semibold">Delete Payment Option</h3>
            <p className="text-sm text-[#111111]/80">
              Permanently remove <strong>{form.manualPaymentOptions[deletingPaymentIdx].name}</strong>? Click &ldquo;Save Changes&rdquo; afterwards to commit permanently to checkout.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingPaymentIdx(null)}
                className="px-4 py-2 rounded-lg border border-[#EAE7E1] text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setForm({
                    ...form,
                    manualPaymentOptions: form.manualPaymentOptions.filter((_, i) => i !== deletingPaymentIdx),
                  });
                  setDeletingPaymentIdx(null);
                }}
                className="px-5 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold"
              >
                REMOVE OPTION
              </button>
            </div>
          </div>
        </div>
      )}

      {deletingFaqIdx !== null && (form.faqItems || [])[deletingFaqIdx] && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setDeletingFaqIdx(null)}
        >
          <div className={`${CARD_CLS} max-w-md w-full p-6 space-y-4`} onClick={(e) => e.stopPropagation()}>
            <h3 className="font-serif text-2xl font-semibold">Delete FAQ Item</h3>
            <p className="text-sm text-[#111111]/80">
              Permanently remove FAQ{' '}
              <strong>
                {(form.faqItems || [])[deletingFaqIdx].question || `#0${deletingFaqIdx + 1}`}
              </strong>
              ? Click &ldquo;Save Changes&rdquo; afterwards to commit permanently.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingFaqIdx(null)}
                className="px-4 py-2 rounded-lg border border-[#EAE7E1] text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setForm({
                    ...form,
                    faqItems: (form.faqItems || []).filter((_, i) => i !== deletingFaqIdx),
                  });
                  setDeletingFaqIdx(null);
                }}
                className="px-5 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold"
              >
                REMOVE FAQ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
