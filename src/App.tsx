import { AnimatePresence, motion } from 'motion/react';
import { BrandLogo } from './components/BrandLogo';
import { CartDrawer } from './components/CartDrawer';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { WhatsAppFloat } from './components/WhatsAppFloat';
import { StoreProvider, useStore } from './context/StoreContext';
import { AccountPage } from './pages/AccountPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { CollectionPage } from './pages/CollectionPage';
import { HomePage } from './pages/HomePage';
import { AboutPage, ContactPage, CustomCmsPage, FaqPage, PolicyPage } from './pages/InfoPages';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { TrackOrderPage } from './pages/TrackOrderPage';

function AppRouter() {
  const { route, settings, isAdmin, navigate } = useStore();
  const path = route.split('?')[0];
  const previewRequested = route.includes('preview=1');

  // Separate protected Admin Console workspace
  if (path === '/admin' || path.startsWith('/admin/')) {
    return <AdminDashboardPage />;
  }

  // Maintenance Mode Gate for public visitors
  if (settings?.maintenanceMode && !isAdmin && !previewRequested) {
    const waDigits = (settings.whatsappNumber || '+923331596574').replace(/\D/g, '');
    return (
      <div className="min-h-screen bg-[#111111] text-[#F8F5EF] flex flex-col items-center justify-center px-6 py-12 text-center relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top,rgba(198,154,67,0.16)_0%,rgba(17,17,17,0)_60%)]"
        />
        <div className="relative z-10 max-w-lg w-full bg-[#181614] border border-[#C69A43]/35 rounded-2xl p-8 sm:p-10 shadow-2xl space-y-6">
          <div className="inline-flex bg-white rounded-xl px-5 py-2.5 shadow-sm">
            <BrandLogo variant="footer" className="!border-0 !shadow-none !px-0 !py-0" />
          </div>
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#C69A43]">
              Atelier Refinement
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-white">
              We&apos;ll Return Shortly
            </h1>
            <p className="text-sm text-[#EAE7E1]/80 leading-relaxed pt-1">
              {settings.maintenanceMessage ||
                'Our atelier storefront is undergoing scheduled refinement. Please check back shortly or message our concierge on WhatsApp.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <a
              href={`https://wa.me/${waDigits}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-6 py-3 rounded-lg bg-[#C69A43] text-[#111111] text-xs font-bold uppercase tracking-wider hover:brightness-105 transition"
            >
              WhatsApp Concierge
            </a>
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="px-5 py-3 rounded-lg border border-[#C69A43]/40 text-xs font-semibold uppercase tracking-wider text-[#C69A43] hover:bg-[#C69A43]/10 transition cursor-pointer"
            >
              Store Owner Login
            </button>
          </div>
          <p className="text-[11px] text-[#EAE7E1]/50">
            {settings.contactEmail} · {settings.contactPhone}
          </p>
        </div>
      </div>
    );
  }

  let page = <HomePage />;
  if (path === '/men') {
    page = <CollectionPage mode="men" />;
  } else if (path === '/women') {
    page = <CollectionPage mode="women" />;
  } else if (path === '/shop') {
    page = <CollectionPage mode="shop" />;
  } else if (path.startsWith('/collection/')) {
    const slug = path.replace('/collection/', '');
    page = <CollectionPage mode="collection" collectionSlug={slug} />;
  } else if (path.startsWith('/product/')) {
    const slug = path.replace('/product/', '');
    page = <ProductDetailPage slug={slug} />;
  } else if (path === '/checkout') {
    page = <CheckoutPage />;
  } else if (path === '/track-order') {
    page = <TrackOrderPage />;
  } else if (path === '/account') {
    page = <AccountPage />;
  } else if (path === '/about') {
    page = <AboutPage />;
  } else if (path === '/contact') {
    page = <ContactPage />;
  } else if (path === '/faq') {
    page = <FaqPage />;
  } else if (path === '/policy/shipping') {
    page = <PolicyPage type="shipping" />;
  } else if (path === '/policy/returns') {
    page = <PolicyPage type="returns" />;
  } else if (path === '/policy/exchange') {
    page = <CustomCmsPage slug="policy/exchange" />;
  } else if (path === '/policy/privacy') {
    page = <PolicyPage type="privacy" />;
  } else if (path === '/policy/terms') {
    page = <PolicyPage type="terms" />;
  } else if (path.startsWith('/page/')) {
    const slug = path.replace('/page/', '');
    page = <CustomCmsPage slug={slug} />;
  }

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{
        backgroundColor: 'var(--brand-bg, #FFFFFF)',
        color: 'var(--brand-text, #35180F)',
      }}
    >
      {settings?.maintenanceMode && (isAdmin || previewRequested) && (
        <div className="bg-[#111111] text-[#C69A43] border-b border-[#C69A43]/40 px-4 py-1.5 text-center text-xs font-medium tracking-wide">
          Maintenance Mode Active (Admin Preview Only) — Public visitors currently see the holding screen.
        </div>
      )}
      <Navbar />
      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={path}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            {page}
          </motion.div>
        </AnimatePresence>
      </main>
      <Footer />
      <CartDrawer />
      <WhatsAppFloat />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <AppRouter />
    </StoreProvider>
  );
}
