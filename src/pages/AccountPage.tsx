import React, { useEffect, useState } from 'react';
import { LogOut, MapPin, Package, PackageSearch, Plus, Trash2, User as UserIcon } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { formatPKR, formatShortDate } from '../lib/format';
import type { CustomerAddress, Order } from '../types';

export function AccountPage() {
  const {
    route,
    customerUser,
    customerOrders,
    wishlistIds,
    products,
    loginCustomer,
    registerCustomer,
    logoutCustomer,
    refreshCustomerSession,
    showToast,
    navigate,
  } = useStore();

  const initialTabParam = new URLSearchParams(route.split('?')[1] || '').get('tab');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [activeTab, setActiveTab] = useState<'profile' | 'orders' | 'addresses' | 'wishlist'>(
    initialTabParam === 'wishlist' ? 'wishlist' : 'orders',
  );

  // Auth form states
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');

  // Profile & Address editing
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [newAddrLabel, setNewAddrLabel] = useState('Home');
  const [newAddrCity, setNewAddrCity] = useState('Lahore');
  const [newAddrText, setNewAddrText] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (customerUser) {
      setProfileName(customerUser.name);
      setProfilePhone(customerUser.phone);
    }
  }, [customerUser]);

  useEffect(() => {
    if (initialTabParam === 'wishlist') setActiveTab('wishlist');
  }, [initialTabParam]);

  const wishlistProducts = products.filter((p) => wishlistIds.includes(p.id));

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      await loginCustomer(loginEmail, loginPassword);
    } catch (err: unknown) {
      setAuthError((err as Error).message);
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      await registerCustomer(regName, regEmail, regPhone, regPassword);
    } catch (err: unknown) {
      setAuthError((err as Error).message);
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/account/profile', {
        method: 'PUT',
        authMode: 'customer',
        body: JSON.stringify({ name: profileName, phone: profilePhone }),
      });
      await refreshCustomerSession();
      showToast('Profile updated.');
    } catch (err: unknown) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerUser || !newAddrText.trim()) return;
    const nextAddr: CustomerAddress = {
      id: `addr-${Date.now()}`,
      label: newAddrLabel || 'Home',
      fullName: customerUser.name,
      phone: customerUser.phone || '+92',
      city: newAddrCity || 'Lahore',
      address: newAddrText.trim(),
      isDefault: customerUser.addresses.length === 0,
    };
    try {
      await apiRequest('/api/account/profile', {
        method: 'PUT',
        authMode: 'customer',
        body: JSON.stringify({ addresses: [...customerUser.addresses, nextAddr] }),
      });
      setNewAddrText('');
      await refreshCustomerSession();
      showToast('Delivery address saved.');
    } catch (err: unknown) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleDeleteAddress = async (id: string) => {
    if (!customerUser) return;
    try {
      await apiRequest('/api/account/profile', {
        method: 'PUT',
        authMode: 'customer',
        body: JSON.stringify({
          addresses: customerUser.addresses.filter((a) => a.id !== id),
        }),
      });
      await refreshCustomerSession();
      showToast('Address removed.', 'info');
    } catch (err: unknown) {
      showToast((err as Error).message, 'error');
    }
  };

  if (!customerUser) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-14 space-y-14">
        <div className="max-w-md mx-auto bg-white border border-[#35180F]/15 p-8 space-y-6">
          <div className="text-center space-y-1">
            <p className="text-xs tracking-[0.2em] text-[#650B19] uppercase font-medium">
              Client Portal
            </p>
            <h1 className="font-serif text-3xl font-semibold text-[#35180F]">
              {authMode === 'login' ? 'Welcome Back' : 'Create Client Account'}
            </h1>
          </div>

          <div className="grid grid-cols-2 border border-[#35180F]/15 p-1 bg-[#FFF5E4]">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthError('');
              }}
              className={`py-2 text-xs font-semibold transition-colors ${
                authMode === 'login' ? 'bg-[#650B19] text-white' : 'text-[#35180F]/70'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setAuthError('');
              }}
              className={`py-2 text-xs font-semibold transition-colors ${
                authMode === 'register' ? 'bg-[#650B19] text-white' : 'text-[#35180F]/70'
              }`}
            >
              Register
            </button>
          </div>

          {authError && (
            <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-800">
              {authError}
            </div>
          )}

          {authMode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#35180F]/75 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full border border-[#35180F]/20 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#650B19]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#35180F]/75 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full border border-[#35180F]/20 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#650B19]"
                />
              </div>
              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-3 bg-[#650B19] hover:bg-[#4A0712] text-white text-xs font-semibold tracking-[0.14em] transition-colors disabled:opacity-60"
              >
                {authSubmitting ? 'SIGNING IN...' : 'SIGN IN'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#35180F]/75 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  className="w-full border border-[#35180F]/20 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#650B19]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#35180F]/75 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  className="w-full border border-[#35180F]/20 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#650B19]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#35180F]/75 mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  required
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="+92 300 0000000"
                  className="w-full border border-[#35180F]/20 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#650B19]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#35180F]/75 mb-1">
                  Password (min 6 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  className="w-full border border-[#35180F]/20 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#650B19]"
                />
              </div>
              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-3 bg-[#650B19] hover:bg-[#4A0712] text-white text-xs font-semibold tracking-[0.14em] transition-colors disabled:opacity-60"
              >
                {authSubmitting ? 'CREATING ACCOUNT...' : 'CREATE ACCOUNT'}
              </button>
            </form>
          )}

          <div className="pt-4 border-t border-[#35180F]/10 text-center">
            <button
              type="button"
              onClick={() => navigate('/track-order')}
              className="text-xs font-medium text-[#650B19] hover:underline underline-offset-4 inline-flex items-center gap-1.5"
            >
              <PackageSearch className="w-3.5 h-3.5" /> Track a Guest Order by Order ID
            </button>
          </div>
        </div>

        {/* Guest Wishlist Preview */}
        {wishlistProducts.length > 0 && (
          <section className="pt-8 border-t border-[#35180F]/10">
            <h2 className="font-serif text-2xl font-semibold text-[#35180F] mb-6">
              Your Saved Wishlist ({wishlistProducts.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {wishlistProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 lg:py-16">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-8 border-b border-[#35180F]/10">
        <div>
          <p className="text-xs tracking-[0.2em] text-[#650B19] uppercase font-medium">
            Client Account
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#35180F] mt-1">
            {customerUser.name}
          </h1>
          <p className="text-xs text-[#35180F]/65 mt-1">{customerUser.email}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start">
          <button
            type="button"
            onClick={() => navigate('/track-order')}
            className="px-4 py-2.5 border border-[#650B19]/30 text-[#650B19] hover:bg-[#650B19] hover:text-white text-xs font-medium inline-flex items-center gap-2 transition-colors"
          >
            <PackageSearch className="w-4 h-4" /> Track by Order ID
          </button>
          <button
            type="button"
            onClick={logoutCustomer}
            className="px-4 py-2.5 border border-[#35180F]/20 hover:border-red-700 hover:text-red-700 text-xs font-medium inline-flex items-center gap-2"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 py-6">
        {(
          [
            { id: 'orders', label: `Orders (${customerOrders.length})`, icon: Package },
            { id: 'wishlist', label: `Wishlist (${wishlistProducts.length})`, icon: UserIcon },
            { id: 'addresses', label: `Addresses (${customerUser.addresses.length})`, icon: MapPin },
            { id: 'profile', label: 'Profile Settings', icon: UserIcon },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 text-xs font-medium border transition-colors ${
              activeTab === tab.id
                ? 'bg-[#650B19] text-white border-[#650B19]'
                : 'bg-white text-[#35180F] border-[#35180F]/15 hover:border-[#650B19]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          {customerOrders.length === 0 ? (
            <div className="p-12 text-center bg-white border border-[#35180F]/10 space-y-3">
              <p className="font-serif text-2xl font-semibold">No orders placed yet</p>
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="px-6 py-2.5 bg-[#650B19] text-white text-xs font-semibold tracking-wider"
              >
                Explore Collection
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto border border-[#35180F]/12 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#FFF5E4] border-b border-[#35180F]/10 text-xs text-[#35180F]/65 uppercase">
                  <tr>
                    <th className="py-3.5 px-4">Order #</th>
                    <th className="py-3.5 px-4">Date</th>
                    <th className="py-3.5 px-4">Items</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Total</th>
                    <th className="py-3.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#35180F]/10">
                  {customerOrders.map((ord) => (
                    <tr key={ord.id} className="hover:bg-[#FFF5E4]/60">
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#650B19]">
                        {ord.orderNumber}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#35180F]/75">
                        {formatShortDate(ord.createdAt)}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {ord.items.reduce((s, i) => s + i.quantity, 0)} piece(s)
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium">{ord.status}</td>
                      <td className="py-3.5 px-4 text-right font-semibold tabular-nums">
                        {formatPKR(ord.totalAmount)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedOrder(ord)}
                          className="text-xs font-semibold text-[#650B19] underline underline-offset-4"
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'wishlist' && (
        <div>
          {wishlistProducts.length === 0 ? (
            <div className="p-12 text-center bg-white border border-[#35180F]/10">
              <p className="font-serif text-2xl font-semibold">Your wishlist is empty</p>
              <p className="text-sm text-[#35180F]/65 mt-1">
                Tap the heart icon on any piece to save it here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {wishlistProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'addresses' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="space-y-4">
            <h2 className="font-serif text-2xl font-semibold">Saved Addresses</h2>
            {customerUser.addresses.length === 0 ? (
              <p className="text-sm text-[#35180F]/65">No saved delivery addresses yet.</p>
            ) : (
              customerUser.addresses.map((addr) => (
                <div
                  key={addr.id}
                  className="p-5 border border-[#35180F]/12 bg-white flex items-start justify-between gap-4"
                >
                  <div className="space-y-1 text-sm">
                    <p className="font-semibold text-[#650B19]">
                      {addr.label} · {addr.city}
                    </p>
                    <p className="text-[#35180F]/80">{addr.address}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteAddress(addr.id)}
                    aria-label="Delete address"
                    className="p-1.5 text-[#35180F]/40 hover:text-red-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleAddAddress}
            className="p-6 bg-white border border-[#35180F]/12 space-y-4"
          >
            <h3 className="font-serif text-xl font-semibold">Add New Address</h3>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={newAddrLabel}
                onChange={(e) => setNewAddrLabel(e.target.value)}
                placeholder="Label (Home / Office)"
                className="bg-[#FFF5E4] border border-[#35180F]/15 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={newAddrCity}
                onChange={(e) => setNewAddrCity(e.target.value)}
                placeholder="City"
                className="bg-[#FFF5E4] border border-[#35180F]/15 px-3 py-2 text-sm"
              />
            </div>
            <textarea
              required
              rows={3}
              value={newAddrText}
              onChange={(e) => setNewAddrText(e.target.value)}
              placeholder="Complete street address..."
              className="w-full bg-[#FFF5E4] border border-[#35180F]/15 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="px-5 py-2.5 bg-[#650B19] hover:bg-[#4A0712] text-white text-xs font-semibold tracking-wider inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" /> SAVE ADDRESS
            </button>
          </form>
        </div>
      )}

      {activeTab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="max-w-lg p-6 sm:p-8 bg-white border border-[#35180F]/12 space-y-4"
        >
          <h2 className="font-serif text-2xl font-semibold">Profile Details</h2>
          <div>
            <label className="block text-xs font-medium text-[#35180F]/75 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full border border-[#35180F]/20 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#35180F]/75 mb-1">Phone</label>
            <input
              type="tel"
              value={profilePhone}
              onChange={(e) => setProfilePhone(e.target.value)}
              className="w-full border border-[#35180F]/20 px-3.5 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            className="px-6 py-3 bg-[#650B19] hover:bg-[#4A0712] text-white text-xs font-semibold tracking-wider"
          >
            SAVE PROFILE
          </button>
        </form>
      )}

      {/* Order Details Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            className="bg-white max-w-lg w-full p-6 sm:p-8 space-y-4 border border-[#35180F]/15"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#35180F]/10">
              <h3 className="font-serif text-2xl font-semibold">
                Order {selectedOrder.orderNumber}
              </h3>
              <span className="text-xs font-semibold text-[#650B19]">{selectedOrder.status}</span>
            </div>
            <div className="space-y-1.5 text-xs text-[#35180F]/75">
              <p>Placed: {formatShortDate(selectedOrder.createdAt)}</p>
              <p>Delivery: {selectedOrder.deliveryAddress}, {selectedOrder.city}</p>
              <p>Payment: {selectedOrder.paymentMethod.replace(/_/g, ' ')}</p>
              {selectedOrder.trackingNumber && (
                <p className="font-mono text-[#650B19]">
                  Tracking ID: {selectedOrder.trackingNumber}
                </p>
              )}
              {selectedOrder.orderNote && (
                <p className="text-[#35180F]/85">Note: {selectedOrder.orderNote}</p>
              )}
            </div>
            <div className="divide-y divide-[#35180F]/10 border-y border-[#35180F]/10">
              {selectedOrder.items.map((item, idx) => (
                <div key={idx} className="py-2.5 flex justify-between text-sm">
                  <div>
                    <p className="font-medium">{item.name}</p>
                    <p className="text-xs text-[#35180F]/60">
                      {item.size} · {item.color} · Qty {item.quantity}
                    </p>
                  </div>
                  <span className="tabular-nums font-medium">
                    {formatPKR(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex justify-between font-semibold text-base pt-1">
              <span>Total</span>
              <span className="text-[#650B19] tabular-nums">{formatPKR(selectedOrder.totalAmount)}</span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedOrder(null)}
              className="w-full py-2.5 bg-[#650B19] hover:bg-[#4A0712] text-white text-xs font-semibold tracking-wider"
            >
              CLOSE
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
