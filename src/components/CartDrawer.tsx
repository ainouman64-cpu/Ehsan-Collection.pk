import { Minus, Plus, ShoppingBag, Trash2, Truck, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatPKR } from '../lib/format';

export function CartDrawer() {
  const {
    cart,
    cartOpen,
    setCartOpen,
    orderNote,
    setOrderNote,
    updateCartQuantity,
    removeFromCart,
    cartSubtotal,
    cartDiscountTotal,
    cartNetSubtotal,
    deliveryFee,
    cartFinalTotal,
    settings,
    navigate,
  } = useStore();

  if (!cartOpen) return null;

  const freeThreshold = settings?.freeDeliveryThreshold ?? 5000;
  const remainingForFree = Math.max(0, freeThreshold - cartNetSubtotal);
  const progressPct =
    freeThreshold <= 0 ? 100 : Math.min(100, Math.round((cartNetSubtotal / freeThreshold) * 100));

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-[#35180F]/50 transition-opacity"
        onClick={() => setCartOpen(false)}
        aria-hidden="true"
      />
      <aside
        aria-label="Shopping Bag"
        className="relative w-full max-w-md bg-white h-full shadow-2xl flex flex-col border-l border-[#35180F]/15"
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#35180F]/10 bg-[#FFF5E4] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#650B19]" />
            <h2 className="font-serif text-2xl font-semibold text-[#35180F]">
              Your Shopping Bag
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(false)}
            aria-label="Close shopping bag"
            className="p-2 text-[#35180F]/70 hover:text-[#650B19]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Dynamic Free Shipping Progress Bar */}
        {cart.length > 0 && (
          <div className="px-6 py-3.5 bg-[#F8E8C8]/50 border-b border-[#35180F]/10 space-y-2">
            <div className="flex items-center gap-2 text-xs text-[#35180F]/85">
              <Truck className="w-4 h-4 text-[#650B19] shrink-0" />
              {remainingForFree === 0 ? (
                <span className="text-[#650B19] font-medium">
                  Unlocked! Complimentary delivery on orders above {formatPKR(freeThreshold)}.
                </span>
              ) : (
                <span>
                  Add <strong className="text-[#650B19] tabular-nums">{formatPKR(remainingForFree)}</strong> more for complimentary delivery.
                </span>
              )}
            </div>
            <div className="w-full h-1.5 bg-[#35180F]/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#650B19] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Items List */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <ShoppingBag className="w-10 h-10 text-[#35180F]/25 mb-3" />
              <p className="font-serif text-xl font-medium text-[#35180F]">
                Your bag is currently empty
              </p>
              <p className="text-sm text-[#35180F]/65 mt-1 max-w-xs">
                Explore our men&apos;s suiting and women&apos;s couture ensembles crafted with Quality, Beauty &amp; Trust.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  navigate('/shop');
                }}
                className="mt-6 px-6 py-2.5 rounded-md bg-[#650B19] text-[#F8E8C8] text-xs font-semibold tracking-wider hover:bg-[#4A0712] transition-colors"
              >
                Explore Collection
              </button>
            </div>
          ) : (
            <>
              {cart.map((item) => (
                <div
                  key={`${item.productId}-${item.size}-${item.color}`}
                  className="flex gap-4 pb-5 border-b border-[#35180F]/10"
                >
                  <div
                    onClick={() => {
                      setCartOpen(false);
                      navigate(`/product/${item.slug}`);
                    }}
                    className="w-20 aspect-[3/4] bg-[#FFF5E4] rounded-md shrink-0 overflow-hidden cursor-pointer border border-[#35180F]/10"
                  >
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center font-serif text-[#650B19]">
                        EC
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[#35180F] leading-snug line-clamp-2">
                          {item.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.productId, item.size, item.color)}
                          aria-label={`Remove ${item.name}`}
                          className="p-1 text-[#35180F]/45 hover:text-[#650B19] transition-colors shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-xs text-[#35180F]/65 mt-1">
                        {item.size} · {item.color}
                      </p>
                    </div>

                    <div className="flex items-center justify-between mt-3">
                      <div className="inline-flex items-center border border-[#35180F]/15 rounded-md overflow-hidden">
                        <button
                          type="button"
                          onClick={() =>
                            updateCartQuantity(item.productId, item.size, item.color, item.quantity - 1)
                          }
                          aria-label="Decrease quantity"
                          className="w-7 h-7 flex items-center justify-center hover:bg-[#FFF5E4]"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-8 text-center text-xs font-medium tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateCartQuantity(item.productId, item.size, item.color, item.quantity + 1)
                          }
                          aria-label="Increase quantity"
                          className="w-7 h-7 flex items-center justify-center hover:bg-[#FFF5E4]"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <span className="text-sm font-semibold text-[#650B19] tabular-nums">
                        {formatPKR(item.price * item.quantity)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}

              {/* Order Note */}
              <div className="pt-1 space-y-1.5">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#35180F]/70">
                  Order / Tailoring Note (Optional)
                </label>
                <textarea
                  rows={2}
                  value={orderNote}
                  onChange={(e) => setOrderNote(e.target.value)}
                  placeholder="Add custom stitching measurements, gift message, or courier timing note..."
                  className="w-full rounded-md border border-[#35180F]/15 bg-[#FFF5E4] px-3 py-2 text-xs text-[#35180F] focus:outline-none focus:border-[#650B19]"
                />
              </div>
            </>
          )}
        </div>

        {/* Summary & Checkout CTA */}
        {cart.length > 0 && (
          <div className="px-6 py-5 bg-[#FFF5E4] border-t border-[#35180F]/10 space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#35180F]/75">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatPKR(cartSubtotal)}</span>
              </div>
              {cartDiscountTotal > 0 && (
                <div className="flex justify-between text-[#650B19]">
                  <span>Savings</span>
                  <span className="tabular-nums">− {formatPKR(cartDiscountTotal)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#35180F]/75">
                <span>Delivery Charges</span>
                <span className="tabular-nums">
                  {deliveryFee === 0 ? 'Complimentary' : formatPKR(deliveryFee)}
                </span>
              </div>
              <div className="flex justify-between pt-2.5 border-t border-[#35180F]/10 text-base font-semibold text-[#35180F]">
                <span>Total</span>
                <span className="tabular-nums text-[#650B19]">{formatPKR(cartFinalTotal)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setCartOpen(false);
                navigate('/checkout');
              }}
              className="w-full py-3.5 px-6 rounded-md bg-[#650B19] hover:bg-[#4A0712] text-[#F8E8C8] text-xs font-semibold tracking-[0.14em] transition-colors"
            >
              PROCEED TO CHECKOUT
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
