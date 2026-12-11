import React, { useState } from 'react';
import {
  ChevronDown,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Send,
} from 'lucide-react';
import { motion } from 'motion/react';
import { BrandLogo } from '../components/BrandLogo';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { buildWhatsAppUrl, formatPKR } from '../lib/format';

// ============================================================================
// 1. ABOUT US PAGE
// ============================================================================
export function AboutPage() {
  const { settings, navigate } = useStore();
  const about = settings?.aboutContent;

  const pillars = [
    {
      num: '01',
      title: 'Brand Introduction',
      body:
        about?.brandIntroduction ||
        'EHSAN COLLECTION is a men’s and women’s clothing house dedicated to refined Pakistani attire—spanning unstitched cottons, ready-to-wear ensembles, formal sherwanis, and festive couture.',
    },
    {
      num: '02',
      title: 'Our Story',
      body:
        about?.ourStory ||
        'Built around the founding motto "Quality, Beauty & Trust," EHSAN COLLECTION was established to offer customers dependable fabric quality and thoughtful silhouettes across everyday and occasion wear.',
    },
    {
      num: '03',
      title: 'Our Mission',
      body:
        about?.ourMission ||
        'Our mission is to deliver thoughtfully crafted men’s and women’s garments with honest fabric descriptions, clear pricing in PKR, and attentive client care from selection to doorstep delivery.',
    },
    {
      num: '04',
      title: 'Our Vision',
      body:
        about?.ourVision ||
        'Our vision is to be a trusted wardrobe destination for discerning households seeking timeless Pakistani elegance, disciplined tailoring, and consistent service.',
    },
    {
      num: '05',
      title: 'Commitment to Quality',
      body:
        about?.commitmentToQuality ||
        'Every unstitched meter and stitched piece goes through careful visual and material checks before dispatch.',
    },
    {
      num: '06',
      title: 'Customer Satisfaction',
      body:
        about?.customerSatisfaction ||
        'We value transparent communication at every step through direct WhatsApp assistance and clear order confirmation updates.',
    },
  ];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-14 lg:py-20 space-y-16">
      {/* Hero Split */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center"
      >
        <div className="lg:col-span-6 space-y-5">
          <p className="text-xs tracking-[0.22em] text-[#650B19] uppercase font-semibold">
            About {settings?.storeName || 'EHSAN COLLECTION'}
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-[#35180F]">
            {about?.heading || settings?.slogan || 'Quality, Beauty & Trust.'}
          </h1>
          <p className="text-base text-[#35180F]/80 leading-relaxed">
            {pillars[0].body}
          </p>
          <p className="text-base text-[#35180F]/80 leading-relaxed">
            {pillars[1].body}
          </p>
          <div className="pt-2 flex flex-wrap gap-4">
            <button
              type="button"
              onClick={() => navigate('/men')}
              className="px-6 py-3 bg-[#650B19] hover:bg-[#4A0712] text-white text-xs font-semibold tracking-wider transition-colors"
            >
              EXPLORE MEN&apos;S COLLECTION
            </button>
            <button
              type="button"
              onClick={() => navigate('/women')}
              className="px-6 py-3 border border-[#650B19] text-[#650B19] hover:bg-[#650B19] hover:text-white text-xs font-semibold tracking-wider transition-colors"
            >
              EXPLORE WOMEN&apos;S COLLECTION
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 grid grid-cols-2 gap-4">
          <div className="aspect-[3/4] bg-[#FFF5E4] border border-[#35180F]/10 overflow-hidden">
            <img
              src={about?.brandImages?.[0] || '/src/assets/images/men_emerald_coat_1794846850512.jpg'}
              alt={`${settings?.storeName || 'EHSAN COLLECTION'} Menswear Tailoring`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top"
            />
          </div>
          <div className="aspect-[3/4] bg-[#FFF5E4] border border-[#35180F]/10 overflow-hidden mt-8">
            <img
              src={about?.brandImages?.[1] || '/src/assets/images/women_emerald_suit_1794846851933.jpg'}
              alt={`${settings?.storeName || 'EHSAN COLLECTION'} Womenswear Embroidery`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top"
            />
          </div>
        </div>
      </motion.section>

      {/* Brand Crest Divider */}
      <div className="py-10 border-y border-[#35180F]/10 flex flex-col items-center text-center">
        <BrandLogo variant="main" />
      </div>

      {/* Mission, Vision, Quality, Customer Satisfaction Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {pillars.slice(2).map((item) => (
          <div
            key={item.num}
            className="p-8 bg-[#FFF5E4] border border-[#35180F]/10 space-y-3"
          >
            <p className="font-mono text-xs font-semibold text-[#C99A35]">{item.num}.</p>
            <h2 className="font-serif text-2xl font-semibold text-[#650B19]">
              {item.title}
            </h2>
            <p className="text-sm sm:text-base text-[#35180F]/80 leading-relaxed">
              {item.body}
            </p>
          </div>
        ))}
      </section>

      {/* Atelier Photography Band */}
      <section className="grid grid-cols-1 lg:grid-cols-12 border border-[#35180F]/10 bg-white">
        <div className="lg:col-span-7 aspect-[16/9] bg-[#FFF5E4] overflow-hidden">
          <img
            src={settings?.promoBanner?.imageUrl || '/src/assets/images/atelier_fabric_banner_1794846854530.jpg'}
            alt={`${settings?.storeName || 'EHSAN COLLECTION'} Fabric Craftsmanship`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="lg:col-span-5 p-8 sm:p-12 flex flex-col justify-center space-y-4">
          <p className="text-xs tracking-[0.2em] text-[#650B19] uppercase font-semibold">
            Client Assistance
          </p>
          <h2 className="font-serif text-3xl font-semibold text-[#35180F]">
            Need Sizing or Fabric Guidance?
          </h2>
          <p className="text-sm text-[#35180F]/75 leading-relaxed">
            Reach our client support team directly for unstitched cloth dimensions, stitched garment measurements, or order questions.
          </p>
          <div>
            <button
              type="button"
              onClick={() => navigate('/contact')}
              className="px-6 py-3 bg-[#650B19] hover:bg-[#4A0712] text-white text-xs font-semibold tracking-wider transition-colors"
            >
              CONTACT US
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// 2. CONTACT US PAGE
// ============================================================================
export function ContactPage() {
  const { settings, showToast } = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('Product & Sizing Inquiry');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const whatsapp = settings?.whatsappNumber || '+923331596574';
  const contactPhone = settings?.contactPhone || '+92 333 1596574';
  const contactEmail = settings?.contactEmail || 'concierge@ehsancollection.pk';
  const storeAddress =
    settings?.storeAddress || '42-C MM Alam Road, Gulberg III, Lahore, Pakistan';
  const social = settings?.socialLinks;

  const mapsQueryUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(storeAddress)}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, phone, subject, message }),
      });
      setSent(true);
      setName('');
      setEmail('');
      setPhone('');
      setMessage('');
      showToast(res.message);
    } catch (err: unknown) {
      showToast((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-14 lg:py-20 space-y-14">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        {/* Left: Direct Contact Details & Social */}
        <div className="lg:col-span-5 space-y-6">
          <div>
            <p className="text-xs tracking-[0.22em] text-[#650B19] uppercase font-semibold">
              Client Concierge
            </p>
            <h1 className="font-serif text-4xl font-semibold text-[#35180F] mt-1">
              Contact {settings?.storeName || 'EHSAN COLLECTION'}
            </h1>
            <p className="text-sm text-[#35180F]/75 leading-relaxed mt-2">
              {settings?.footerContent?.serviceHours ||
                'Connect with our studio for garment inquiries, order tracking, or exchange assistance.'}
            </p>
          </div>

          <div className="space-y-4 p-6 bg-[#FFF5E4] border border-[#35180F]/10 text-sm">
            <a
              href={`tel:${contactPhone.replace(/\s+/g, '')}`}
              className="flex items-center gap-3 hover:text-[#650B19] transition-colors"
            >
              <Phone className="w-5 h-5 text-[#650B19] shrink-0" />
              <div>
                <span className="text-[11px] uppercase tracking-wider text-[#35180F]/55 block">
                  Phone
                </span>
                <span className="font-medium tabular-nums">{contactPhone}</span>
              </div>
            </a>

            <a
              href={buildWhatsAppUrl(
                whatsapp,
                'Assalam-o-Alaikum EHSAN COLLECTION, I would like to connect with your support team.',
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 hover:text-[#650B19] transition-colors"
            >
              <MessageCircle className="w-5 h-5 text-[#650B19] shrink-0" />
              <div>
                <span className="text-[11px] uppercase tracking-wider text-[#35180F]/55 block">
                  WhatsApp
                </span>
                <span className="font-medium tabular-nums">{whatsapp}</span>
              </div>
            </a>

            <a
              href={`mailto:${contactEmail}`}
              className="flex items-center gap-3 hover:text-[#650B19] transition-colors"
            >
              <Mail className="w-5 h-5 text-[#650B19] shrink-0" />
              <div>
                <span className="text-[11px] uppercase tracking-wider text-[#35180F]/55 block">
                  Email
                </span>
                <span className="font-medium">{contactEmail}</span>
              </div>
            </a>

            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-[#650B19] shrink-0 mt-0.5" />
              <div>
                <span className="text-[11px] uppercase tracking-wider text-[#35180F]/55 block">
                  Store Address
                </span>
                <span className="font-medium">{storeAddress}</span>
              </div>
            </div>
          </div>

          {/* Direct Action Buttons */}
          <div className="flex flex-wrap gap-3">
            <a
              href={buildWhatsAppUrl(
                whatsapp,
                'Assalam-o-Alaikum EHSAN COLLECTION, I have an inquiry from your Contact page.',
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-3 bg-[#650B19] hover:bg-[#4A0712] text-white text-xs font-semibold tracking-wider inline-flex items-center gap-2 transition-colors"
            >
              <MessageCircle className="w-4 h-4 text-[#C99A35]" />
              WHATSAPP NOW
            </a>
            <a
              href={`tel:${contactPhone.replace(/\s+/g, '')}`}
              className="px-5 py-3 border border-[#650B19] text-[#650B19] hover:bg-[#650B19] hover:text-white text-xs font-semibold tracking-wider inline-flex items-center gap-2 transition-colors"
            >
              <Phone className="w-4 h-4" />
              CALL STORE
            </a>
          </div>

          {/* Social Links */}
          {social && (social.facebook || social.instagram || social.tiktok || social.youtube) && (
            <div className="pt-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#35180F]/60 mb-2">
                Follow Us
              </p>
              <div className="flex flex-wrap gap-4 text-sm font-medium text-[#650B19]">
                {social.facebook && (
                  <a href={social.facebook} target="_blank" rel="noopener noreferrer" className="hover:underline">
                    Facebook
                  </a>
                )}
                {social.instagram && (
                  <a href={social.instagram} target="_blank" rel="noopener noreferrer" className="hover:underline">
                    Instagram
                  </a>
                )}
                {social.tiktok && (
                  <a href={social.tiktok} target="_blank" rel="noopener noreferrer" className="hover:underline">
                    TikTok
                  </a>
                )}
                {social.youtube && (
                  <a href={social.youtube} target="_blank" rel="noopener noreferrer" className="hover:underline">
                    YouTube
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right: Contact Form */}
        <div className="lg:col-span-7">
          <form
            onSubmit={handleSubmit}
            className="p-8 bg-white border border-[#35180F]/15 space-y-5"
          >
            <div>
              <h2 className="font-serif text-2xl font-semibold text-[#35180F]">
                Send a Message
              </h2>
              <p className="text-xs text-[#35180F]/65 mt-1">
                Our team reviews every inquiry and replies via phone, WhatsApp, or email.
              </p>
            </div>

            {sent && (
              <div className="p-4 bg-[#650B19] text-white text-xs font-medium">
                Your message has been received by EHSAN COLLECTION. We will respond shortly.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#35180F]/75 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full border border-[#35180F]/20 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#650B19]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#35180F]/75 mb-1">
                  Phone / WhatsApp *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+92 300 0000000"
                  className="w-full border border-[#35180F]/20 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#650B19]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#35180F]/75 mb-1">
                  Email Address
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
                <label className="block text-xs font-medium text-[#35180F]/75 mb-1">
                  Subject
                </label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full border border-[#35180F]/20 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:border-[#650B19]"
                >
                  <option>Product &amp; Sizing Inquiry</option>
                  <option>Order Status / Delivery</option>
                  <option>Return or Exchange Request</option>
                  <option>General Feedback</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#35180F]/75 mb-1">
                Message (min 10 characters) *
              </label>
              <textarea
                required
                minLength={10}
                rows={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Share your question, product name, or Order Number..."
                className="w-full border border-[#35180F]/20 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#650B19]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="px-7 py-3.5 bg-[#650B19] hover:bg-[#4A0712] text-white text-xs font-semibold tracking-[0.14em] inline-flex items-center gap-2 transition-colors disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              {submitting ? 'SENDING...' : 'SEND MESSAGE'}
            </button>
          </form>
        </div>
      </div>

      {/* Store Location / Google Maps Placeholder */}
      <section className="border border-[#35180F]/12 bg-[#FFF5E4] p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#650B19]">
            <MapPin className="w-4 h-4 text-[#C99A35]" />
            Store Location Map
          </div>
          <h2 className="font-serif text-2xl font-semibold text-[#35180F]">
            {storeAddress}
          </h2>
          <p className="text-xs text-[#35180F]/65">
            Google Maps location preview · Address is centrally managed in Store Settings.
          </p>
        </div>
        <a
          href={mapsQueryUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="px-6 py-3 bg-white border border-[#650B19] text-[#650B19] hover:bg-[#650B19] hover:text-white text-xs font-semibold tracking-wider inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          OPEN IN GOOGLE MAPS <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </section>
    </div>
  );
}

// ============================================================================
// 3. POLICY PAGES (SHIPPING, RETURNS, PRIVACY, TERMS)
// ============================================================================
export function PolicyPage({
  type,
}: {
  type: 'shipping' | 'returns' | 'privacy' | 'terms';
}) {
  const { settings, pages: cmsPages, navigate } = useStore();
  const matchedCmsPage = cmsPages.find((p) => p.slug === `policy/${type}`);

  const deliveryFee = settings?.deliveryCharges ?? 350;
  const freeThreshold = settings?.freeDeliveryThreshold ?? 5000;
  const contactEmail = settings?.contactEmail || 'concierge@ehsancollection.pk';
  const whatsapp = settings?.whatsappNumber || '+923331596574';

  const pages = {
    shipping: {
      kicker: 'Customer Service Policy',
      title: 'Shipping Policy',
      sections: [
        {
          heading: '01. Order Processing',
          body:
            settings?.shippingPolicy?.orderProcessing ||
            'Orders are reviewed and prepared according to our active store dispatch schedule.',
        },
        {
          heading: '02. Shipping Information',
          body:
            settings?.shippingPolicy?.shippingInformation ||
            'Shipments are dispatched to the delivery address and phone number provided at checkout.',
        },
        {
          heading: '03. Delivery Areas',
          body:
            settings?.shippingPolicy?.deliveryAreas ||
            'Delivery coverage includes major cities and towns across Pakistan.',
        },
        {
          heading: '04. Delivery Charges',
          body: `Current standard delivery charge is ${formatPKR(deliveryFee)}. Orders with a net merchandise subtotal of ${formatPKR(freeThreshold)} or more qualify for complimentary delivery (both figures are live-configured by the store owner in Admin Settings).`,
        },
        {
          heading: '05. Estimated Delivery Time',
          body:
            settings?.shippingPolicy?.estimatedDeliveryTime ||
            'Estimated delivery timeframes depend on destination city and courier schedule.',
        },
        {
          heading: '06. Tracking Information',
          body:
            settings?.shippingPolicy?.trackingInformation ||
            'Order status updates appear in your Customer Account and can also be requested via WhatsApp using your Order Number.',
        },
        {
          heading: '07. Delayed Orders',
          body:
            settings?.shippingPolicy?.delayedOrders ||
            'Weather or courier route disruptions may occasionally affect transit times. Contact support with your Order Number for assistance.',
        },
        {
          heading: '08. Contact Support',
          body: `${settings?.shippingPolicy?.contactSupport || 'Contact our support team for shipping assistance.'} Reach us at ${contactEmail} or WhatsApp ${whatsapp}.`,
        },
      ],
    },
    returns: {
      kicker: 'Customer Service Policy',
      title: 'Return & Refund Policy',
      sections: [
        {
          heading: '01. Return Eligibility',
          body:
            settings?.returnPolicy?.returnEligibility ||
            'Eligible items must be unused, unwashed, and in original packaging with tags intact.',
        },
        {
          heading: '02. Exchange Conditions',
          body:
            settings?.returnPolicy?.exchangeConditions ||
            'Exchanges are subject to current stock availability.',
        },
        {
          heading: '03. Damaged Products',
          body:
            settings?.returnPolicy?.damagedProducts ||
            'Report any transit damage or manufacturing issue promptly with your Order Number and clear photographs.',
        },
        {
          heading: '04. Incorrect Products',
          body:
            settings?.returnPolicy?.incorrectProducts ||
            'If you receive an incorrect item, notify us with your Order Number and photos for resolution.',
        },
        {
          heading: '05. Return Request Process',
          body:
            settings?.returnPolicy?.returnRequestProcess ||
            'Contact customer support with your Order Number and reason before sending any parcel back.',
        },
        {
          heading: '06. Refund Process',
          body:
            settings?.returnPolicy?.refundProcess ||
            'Approved refunds or store credits are issued after parcel inspection.',
        },
        {
          heading: '07. Non-Returnable Items',
          body:
            settings?.returnPolicy?.nonReturnableItems ||
            'Washed, altered, custom-tailored, or used items without original packaging cannot be returned.',
        },
        {
          heading: '08. Customer Support',
          body: `${settings?.returnPolicy?.customerSupport || 'Contact our support team for assistance.'} Email: ${contactEmail} · WhatsApp: ${whatsapp}.`,
        },
      ],
    },
    privacy: {
      kicker: 'Legal & Privacy',
      title: 'Privacy Policy',
      sections: [
        {
          heading: '01. Customer Information Collection',
          body: settings?.privacyPolicy?.informationCollection || '',
        },
        {
          heading: '02. Name and Phone Number',
          body: settings?.privacyPolicy?.nameAndPhone || '',
        },
        {
          heading: '03. Delivery Address',
          body: settings?.privacyPolicy?.deliveryAddress || '',
        },
        {
          heading: '04. Order Information',
          body: settings?.privacyPolicy?.orderInformation || '',
        },
        {
          heading: '05. Data Usage',
          body: settings?.privacyPolicy?.dataUsage || '',
        },
        {
          heading: '06. Data Protection',
          body: settings?.privacyPolicy?.dataProtection || '',
        },
        {
          heading: '07. Third-Party Services',
          body: settings?.privacyPolicy?.thirdPartyServices || '',
        },
        {
          heading: '08. Cookies & Local Browser Storage',
          body: settings?.privacyPolicy?.cookies || '',
        },
        {
          heading: '09. Customer Privacy Rights',
          body: settings?.privacyPolicy?.customerRights || '',
        },
        {
          heading: '10. Contact Information',
          body: `${settings?.privacyPolicy?.contactInformation || ''} Email: ${contactEmail} · Phone / WhatsApp: ${whatsapp}.`,
        },
      ],
    },
    terms: {
      kicker: 'Legal & Store Terms',
      title: 'Terms & Conditions',
      sections: [
        { heading: '01. Website Usage', body: settings?.termsPolicy?.websiteUsage || '' },
        { heading: '02. Product Information', body: settings?.termsPolicy?.productInformation || '' },
        { heading: '03. Pricing', body: settings?.termsPolicy?.pricing || '' },
        { heading: '04. Orders', body: settings?.termsPolicy?.orders || '' },
        { heading: '05. Payments', body: settings?.termsPolicy?.payments || '' },
        { heading: '06. Cash on Delivery', body: settings?.termsPolicy?.cashOnDelivery || '' },
        { heading: '07. Cancellations', body: settings?.termsPolicy?.cancellations || '' },
        { heading: '08. Product Availability', body: settings?.termsPolicy?.productAvailability || '' },
        {
          heading: '09. Customer Responsibilities',
          body: settings?.termsPolicy?.customerResponsibilities || '',
        },
      ],
    },
  }[type];

  if (matchedCmsPage && matchedCmsPage.status === 'Draft') {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="font-serif text-3xl font-semibold text-[#35180F]">Page Unpublished</h1>
        <p className="text-sm text-[#35180F]/65">
          This policy page is currently unpublished in Website CMS.
        </p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-6 py-3 bg-[#650B19] text-white text-xs font-semibold tracking-wider"
        >
          RETURN TO STORE
        </button>
      </div>
    );
  }

  const cmsEdited =
    matchedCmsPage &&
    matchedCmsPage.status === 'Published' &&
    matchedCmsPage.updatedAt !== matchedCmsPage.createdAt;

  const displayKicker = (cmsEdited && matchedCmsPage?.kicker) || pages.kicker;
  const displayTitle = (cmsEdited && matchedCmsPage?.title) || pages.title;
  const displaySections =
    cmsEdited && matchedCmsPage?.sections && matchedCmsPage.sections.length > 0
      ? matchedCmsPage.sections
      : pages.sections;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 lg:py-20 space-y-10">
      <div className="space-y-2 pb-6 border-b border-[#35180F]/10">
        <p className="text-xs tracking-[0.22em] text-[#650B19] uppercase font-semibold">
          {displayKicker}
        </p>
        <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-[#35180F]">
          {displayTitle}
        </h1>
      </div>

      {cmsEdited && matchedCmsPage?.content && (
        <div className="p-6 sm:p-8 bg-white border border-[#35180F]/10 text-sm sm:text-base text-[#35180F]/85 leading-relaxed whitespace-pre-line">
          {matchedCmsPage.content}
        </div>
      )}

      <div className="space-y-8">
        {displaySections.map((sec) => (
          <section
            key={sec.heading}
            className="p-6 sm:p-7 bg-[#FFF5E4] border border-[#35180F]/10 space-y-2"
          >
            <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#650B19]">
              {sec.heading}
            </h2>
            <p className="text-sm sm:text-base text-[#35180F]/80 leading-relaxed whitespace-pre-line">
              {sec.body}
            </p>
          </section>
        ))}
      </div>

      <div className="pt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => navigate('/contact')}
          className="px-6 py-3 bg-[#650B19] text-white text-xs font-semibold tracking-wider"
        >
          CONTACT SUPPORT
        </button>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-6 py-3 border border-[#35180F]/20 text-xs font-semibold tracking-wider hover:border-[#650B19]"
        >
          RETURN TO STORE
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// 4. FAQ PAGE
// ============================================================================
export function FaqPage() {
  const { settings, navigate } = useStore();
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  const deliveryFee = settings?.deliveryCharges ?? 350;
  const freeThreshold = settings?.freeDeliveryThreshold ?? 5000;

  const defaultFaqs = [
    {
      q: 'How do I place an order on EHSAN COLLECTION?',
      a: 'Select your preferred garment, size, and color, add it to your shopping bag, and proceed to checkout. You may check out as a guest or sign into your customer account.',
    },
    {
      q: 'What payment methods are accepted?',
      a: 'We support Cash on Delivery (COD), Credit/Debit Card inquiry, Bank Transfer, and JazzCash / Easypaisa mobile wallets configured at checkout.',
    },
    {
      q: 'What are the current delivery charges?',
      a: `Standard delivery is ${formatPKR(deliveryFee)}. Orders with a net subtotal of ${formatPKR(freeThreshold)} or higher qualify for complimentary delivery.`,
    },
    {
      q: 'How can I track my order status?',
      a: 'Visit the Track Your Order page using your Order Number and phone number or email, or sign in to your Client Account to follow real-time dispatch and courier tracking updates.',
    },
    {
      q: 'Can I inquire about measurements or fabric details before buying?',
      a: 'Yes. Every product page includes a direct "Inquire on WhatsApp" button and a floating WhatsApp concierge button that pre-fills the product name, price, and link so our team can assist immediately.',
    },
    {
      q: 'How do I request a return or exchange?',
      a: 'Please review our Return & Refund Policy page and reach out to our customer support via WhatsApp or the Contact page with your Order Number before sending back any parcel.',
    },
  ];

  const faqs = Array.isArray(settings?.faqItems)
    ? settings.faqItems.map((item) => ({ q: item.question, a: item.answer }))
    : defaultFaqs;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 lg:py-20 space-y-8">
      <div className="space-y-2 pb-6 border-b border-[#35180F]/10">
        <p className="text-xs tracking-[0.22em] text-[#650B19] uppercase font-semibold">
          Customer Service
        </p>
        <h1 className="font-serif text-4xl font-semibold text-[#35180F]">
          Frequently Asked Questions
        </h1>
      </div>

      {faqs.length === 0 ? (
        <div className="p-8 bg-[#FFF5E4] border border-[#35180F]/10 text-center text-sm text-[#35180F]/70">
          No FAQs currently published.
        </div>
      ) : (
        <div className="divide-y divide-[#35180F]/12 border-y border-[#35180F]/12">
          {faqs.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div key={`${item.q}-${idx}`} className="py-4">
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 text-left py-2"
                >
                  <span className="font-serif text-xl font-semibold text-[#35180F]">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`w-5 h-5 text-[#650B19] shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="text-sm sm:text-base text-[#35180F]/75 leading-relaxed pt-2 pb-1">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="pt-2">
        <button
          type="button"
          onClick={() => navigate('/contact')}
          className="px-6 py-3 bg-[#650B19] text-white text-xs font-semibold tracking-wider"
        >
          STILL HAVE A QUESTION? CONTACT US
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// 5. DYNAMIC WEBSITE PAGES CMS RENDERER (/page/:slug & /policy/exchange)
// ============================================================================
export function CustomCmsPage({ slug }: { slug: string }) {
  const { pages, navigate } = useStore();
  const page = pages.find((p) => p.slug === slug && p.status === 'Published');

  if (!page) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="font-serif text-3xl font-semibold text-[#35180F]">Page Not Found</h1>
        <p className="text-sm text-[#35180F]/65">
          The page you are looking for is unpublished or does not exist.
        </p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-6 py-3 bg-[#650B19] text-white text-xs font-semibold tracking-wider"
        >
          RETURN TO STORE
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 lg:py-20 space-y-10">
      <div className="space-y-2 pb-6 border-b border-[#35180F]/10">
        {page.kicker && (
          <p className="text-xs tracking-[0.22em] text-[#650B19] uppercase font-semibold">
            {page.kicker}
          </p>
        )}
        <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-[#35180F]">
          {page.title}
        </h1>
      </div>

      {page.content && (
        <div className="p-6 sm:p-8 bg-white border border-[#35180F]/10 text-sm sm:text-base text-[#35180F]/85 leading-relaxed whitespace-pre-line">
          {page.content}
        </div>
      )}

      {page.sections && page.sections.length > 0 && (
        <div className="space-y-6">
          {page.sections.map((sec, idx) => (
            <section
              key={idx}
              className="p-6 sm:p-7 bg-[#FFF5E4] border border-[#35180F]/10 space-y-2"
            >
              <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#650B19]">
                {sec.heading}
              </h2>
              <p className="text-sm sm:text-base text-[#35180F]/80 leading-relaxed whitespace-pre-line">
                {sec.body}
              </p>
            </section>
          ))}
        </div>
      )}

      <div className="pt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => navigate('/contact')}
          className="px-6 py-3 bg-[#650B19] text-white text-xs font-semibold tracking-wider"
        >
          CONTACT SUPPORT
        </button>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-6 py-3 border border-[#35180F]/20 text-xs font-semibold tracking-wider hover:border-[#650B19]"
        >
          RETURN TO STORE
        </button>
      </div>
    </div>
  );
}
