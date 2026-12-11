import React, { useState } from 'react';
import {
  ArrowRight,
  ChevronRight,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { motion } from 'motion/react';
import { apiRequest } from '../lib/api';
import { useStore } from '../context/StoreContext';
import { BrandLogo } from './BrandLogo';

export function Footer() {
  const { settings, navigate, showToast } = useStore();
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [submittingNews, setSubmittingNews] = useState(false);

  const contactPhone = settings?.contactPhone || '+92 333 1596574';
  const contactEmail = settings?.contactEmail || 'concierge@ehsancollection.pk';
  const storeAddress =
    settings?.storeAddress || '42-C MM Alam Road, Gulberg III, Lahore, Pakistan';
  const freeThreshold = settings?.freeDeliveryThreshold ?? 5000;

  const social = settings?.socialLinks || {
    facebook: 'https://facebook.com',
    instagram: 'https://instagram.com',
    tiktok: 'https://tiktok.com',
    youtube: 'https://youtube.com',
  };

  const footerContent = settings?.footerContent || {
    brandBlurb:
      'Premium Quality Clothing for a Stylish and Elegant You.',
    serviceHours: 'Client Concierge available Monday to Saturday, 10:00 AM – 8:00 PM PKT.',
    copyrightText: '© 2026 EHSAN COLLECTION. Quality, Beauty & Trust.',
    showNewsletter: true,
    newsletterHeading: 'Newsletter Signup',
    newsletterSubtitle: 'Subscribe to our newsletter and get the latest fashion trends & exclusive offers.',
    footerDesign: 'editorial',
  };

  const infoLinks = (
    footerContent.infoLinks && footerContent.infoLinks.length > 0
      ? footerContent.infoLinks
      : [
          { id: 'f-info-1', label: 'About Us', to: '/about', enabled: true },
          { id: 'f-info-2', label: 'Shipping Policy', to: '/policy/shipping', enabled: true },
          { id: 'f-info-3', label: 'Return & Refund Policy', to: '/policy/returns', enabled: true },
          { id: 'f-info-4', label: 'Exchange Policy', to: '/policy/exchange', enabled: true },
          { id: 'f-info-5', label: 'Privacy Policy', to: '/policy/privacy', enabled: true },
          { id: 'f-info-6', label: 'Terms & Conditions', to: '/policy/terms', enabled: true },
        ]
  ).filter((l) => l.enabled !== false);

  const quickLinks = (
    footerContent.quickLinks && footerContent.quickLinks.length > 0
      ? footerContent.quickLinks
      : [
          { id: 'f-quick-1', label: "Men's Collection", to: '/men', enabled: true },
          { id: 'f-quick-2', label: "Women's Collection", to: '/women', enabled: true },
          { id: 'f-quick-3', label: 'Track Your Order', to: '/track-order', enabled: true },
          { id: 'f-quick-4', label: 'FAQ', to: '/faq', enabled: true },
          { id: 'f-quick-5', label: 'Contact Us', to: '/contact', enabled: true },
          { id: 'f-quick-6', label: 'Client Account', to: '/account', enabled: true },
        ]
  ).filter((l) => l.enabled !== false);

  const go = (path: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    navigate(path);
  };

  const handleFooterNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setSubmittingNews(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email: newsletterEmail }),
      });
      setNewsletterEmail('');
      showToast(res.message);
    } catch (err: unknown) {
      showToast((err as Error).message, 'error');
    } finally {
      setSubmittingNews(false);
    }
  };

  return (
    <motion.footer
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="relative text-[#2A1C16] overflow-hidden"
    >
      {/* Top Solid Black Trust & Assurance Strip */}
      <div className="bg-[#000000] text-white py-8 px-4 sm:px-6 lg:px-10">
        <div className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-8 text-center">
          <div className="space-y-1.5">
            <Truck className="w-7 h-7 stroke-[1.5] text-[#C99A35] mx-auto mb-2" aria-hidden="true" />
            <p className="text-xs sm:text-sm font-bold tracking-[0.12em] uppercase">FREE SHIPPING</p>
            <p className="text-sm text-white/85 font-serif">
              Free shipping on orders over PKR {freeThreshold.toLocaleString()} all over Pakistan
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="w-7 h-7 rounded-full border border-[#C99A35] flex items-center justify-center mx-auto mb-2">
              <Lock className="w-3.5 h-3.5 stroke-[1.75] text-[#C99A35]" aria-hidden="true" />
            </div>
            <p className="text-xs sm:text-sm font-bold tracking-[0.12em] uppercase">
              100% PAYMENT SECURE
            </p>
            <p className="text-sm text-white/85 font-serif">
              We ensure secure payment &amp; nationwide Cash on Delivery
            </p>
          </div>
        </div>
      </div>

      {/* Clean Plain Warm Cream Editorial Footer */}
      <div
        className="relative overflow-hidden border-t border-[#C99A35]/20"
        style={{
          background: settings?.footerBackground?.trim() || '#F5EFE2',
        }}
      >

        <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-12 py-12 lg:py-16">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8 items-start">
            {/* Column 1: Brand Identity, Tagline, Gold-Icon Contacts & Socials */}
            <div className="lg:col-span-4 space-y-5">
              <div className="space-y-2">
                <BrandLogo
                  variant="compact"
                  srcOverride={footerContent.logoUrl}
                  className="!bg-transparent [&_img]:mix-blend-multiply [&_img]:!bg-transparent [&_img]:h-16 [&_img]:sm:h-20"
                />
                <p className="font-serif italic text-base font-semibold text-[#1E1510]">
                  {settings?.slogan || 'Quality, Beauty & Trust.'}
                </p>
                <div className="w-28 h-[2px] rounded-full bg-gradient-to-r from-[#C99A35] via-[#C99A35]/60 to-transparent" />
              </div>

              <p className="text-sm sm:text-[15px] text-[#35180F]/85 leading-relaxed max-w-xs">
                {footerContent.brandBlurb}
              </p>

              <div className="space-y-3 text-sm text-[#2A1C16]">
                <p className="flex items-start gap-3 leading-relaxed max-w-xs">
                  <span className="w-7 h-7 rounded-full bg-[#C99A35] text-white flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
                    <MapPin className="w-3.5 h-3.5" />
                  </span>
                  <span>{storeAddress}</span>
                </p>
                <a
                  href={`tel:${contactPhone.replace(/\s+/g, '')}`}
                  className="flex items-center gap-3 hover:text-[#650B19] transition-colors tabular-nums"
                >
                  <span className="w-7 h-7 rounded-full bg-[#C99A35] text-white flex items-center justify-center shrink-0 shadow-2xs">
                    <Phone className="w-3.5 h-3.5" />
                  </span>
                  <span>{contactPhone}</span>
                </a>
                <a
                  href={`mailto:${contactEmail}`}
                  className="flex items-center gap-3 hover:text-[#650B19] transition-colors break-all"
                >
                  <span className="w-7 h-7 rounded-full bg-[#C99A35] text-white flex items-center justify-center shrink-0 shadow-2xs">
                    <Mail className="w-3.5 h-3.5" />
                  </span>
                  <span>{contactEmail}</span>
                </a>
              </div>

              {/* Soft Circular Social Buttons */}
              <div className="flex items-center gap-3 pt-1">
                <a
                  href={social.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook"
                  className="w-9 h-9 rounded-full bg-white/90 border border-[#C99A35]/25 text-[#171717] hover:bg-[#C99A35] hover:text-white flex items-center justify-center shadow-2xs transition-colors"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
                    <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.87.24-1.46 1.5-1.46h1.6V4.94c-.28-.04-1.23-.12-2.34-.12-2.31 0-3.9 1.41-3.9 4V11H7.7v3h2.66v8h3.14z" />
                  </svg>
                </a>
                <a
                  href={social.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  className="w-9 h-9 rounded-full bg-white/90 border border-[#C99A35]/25 text-[#171717] hover:bg-[#C99A35] hover:text-white flex items-center justify-center shadow-2xs transition-colors"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="w-4 h-4 stroke-current fill-none"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                  </svg>
                </a>
                <a
                  href={social.tiktok}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="TikTok"
                  className="w-9 h-9 rounded-full bg-white/90 border border-[#C99A35]/25 text-[#171717] hover:bg-[#C99A35] hover:text-white flex items-center justify-center shadow-2xs transition-colors"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
                    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.31 0 .61.05.9.14V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66 6.34 6.34 0 0 0 9.34 22a6.34 6.34 0 0 0 6.34-6.34V8.73a8.19 8.19 0 0 0 4.78 1.52V6.8a4.85 4.85 0 0 1-.87-.11z" />
                  </svg>
                </a>
                <a
                  href={social.youtube}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="YouTube"
                  className="w-9 h-9 rounded-full bg-white/90 border border-[#C99A35]/25 text-[#171717] hover:bg-[#C99A35] hover:text-white flex items-center justify-center shadow-2xs transition-colors"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
                    <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.2 31.2 0 0 0 0 12a31.2 31.2 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1c.5-1.9.5-5.8.5-5.8s0-3.9-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z" />
                  </svg>
                </a>
              </div>
            </div>

            {/* Column 2: Information */}
            <div className="lg:col-span-2">
              <h3 className="flex items-center gap-2.5 font-sans text-lg font-bold text-[#171717] mb-5">
                <span className="w-1 h-5 bg-[#C99A35] rounded-full shrink-0" aria-hidden="true" />
                <span>Information</span>
              </h3>
              <ul className="space-y-3 text-sm sm:text-[15px] text-[#35180F]/90">
                {infoLinks.map((link) => (
                  <li key={link.id}>
                    <a
                      href={link.to}
                      onClick={go(link.to)}
                      className="inline-flex items-center gap-1.5 hover:text-[#650B19] transition-colors"
                    >
                      <ChevronRight className="w-3.5 h-3.5 text-[#C99A35] shrink-0" />
                      <span>{link.label}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* Column 3: Quick Links */}
            <div className="lg:col-span-2">
              <h3 className="flex items-center gap-2.5 font-sans text-lg font-bold text-[#171717] mb-5">
                <span className="w-1 h-5 bg-[#C99A35] rounded-full shrink-0" aria-hidden="true" />
                <span>Quick Links</span>
              </h3>
              <ul className="space-y-3 text-sm sm:text-[15px] text-[#35180F]/90">
                {quickLinks.map((link) => (
                  <li key={link.id}>
                    <a
                      href={link.to}
                      onClick={go(link.to)}
                      className="inline-flex items-center gap-1.5 hover:text-[#650B19] transition-colors"
                    >
                      <ChevronRight className="w-3.5 h-3.5 text-[#C99A35] shrink-0" />
                      <span>{link.label}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* Column 4: Newsletter Signup */}
            {footerContent.showNewsletter !== false && (
              <div className="lg:col-span-4 space-y-5">
                <h3 className="flex items-center gap-2.5 font-sans text-lg font-bold text-[#171717]">
                  <span className="w-1 h-5 bg-[#C99A35] rounded-full shrink-0" aria-hidden="true" />
                  <span>{footerContent.newsletterHeading || 'Newsletter Signup'}</span>
                </h3>
                <p className="text-sm sm:text-[15px] text-[#35180F]/85 leading-relaxed">
                  {footerContent.newsletterSubtitle ||
                    'Subscribe to our newsletter and get the latest fashion trends & exclusive offers.'}
                </p>

                <form
                  onSubmit={handleFooterNewsletter}
                  className="flex items-center rounded-full border border-[#C99A35]/35 bg-white p-1 shadow-xs focus-within:border-[#C99A35] transition-colors"
                >
                  <span className="pl-3.5 pr-1 text-neutral-400 shrink-0" aria-hidden="true">
                    <Mail className="w-4 h-4" />
                  </span>
                  <input
                    type="email"
                    required
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    placeholder="Your Email Address"
                    aria-label="Email address for newsletter"
                    className="flex-1 min-w-0 bg-transparent px-2.5 py-2 text-sm text-[#171717] placeholder:text-neutral-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={submittingNews}
                    className="shrink-0 rounded-full bg-[#B8862D] hover:bg-[#650B19] text-white px-5 sm:px-6 py-2.5 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
                  >
                    <span>{submittingNews ? 'Saving...' : 'Subscribe'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sleek Black Bottom Strip with Gold Top Rule */}
      <div className="bg-[#111111] text-neutral-300 border-t-2 border-[#C99A35] px-4 sm:px-6 lg:px-12 py-4">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm">
          <p className="text-center sm:text-left text-neutral-300">
            {footerContent.copyrightText ||
              `© 2026 ${settings?.storeName || 'Ehsan Collection'}. ${settings?.slogan || 'Quality, Beauty & Trust.'}`}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4 text-neutral-300">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#C99A35]" aria-hidden="true" />
              <span>Secure Payment</span>
            </span>
            <span className="text-neutral-600" aria-hidden="true">
              |
            </span>
            <span>
              {settings?.shippingConfig?.codEnabled !== false
                ? 'Cash on Delivery'
                : 'Verified Online Checkout'}
            </span>
          </div>
        </div>
      </div>
    </motion.footer>
  );
}
