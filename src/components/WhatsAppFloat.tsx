import { motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import { buildWhatsAppUrl, formatPKR } from '../lib/format';

export function WhatsAppFloat() {
  const { settings, route, products } = useStore();
  const path = route.split('?')[0];

  // Never overlap admin workspace or checkout action buttons
  if (path.startsWith('/admin') || path === '/checkout') {
    return null;
  }

  const phone = settings?.whatsappNumber || '+923331596574';

  let message =
    'Assalam-o-Alaikum EHSAN COLLECTION, I would like assistance with your collection.';

  if (path.startsWith('/product/')) {
    const slug = path.replace('/product/', '');
    const activeProduct = products.find((p) => p.slug === slug || p.id === slug);
    const productUrl = typeof window !== 'undefined' ? window.location.href : '';

    if (activeProduct) {
      const effectivePrice = activeProduct.discountPrice ?? activeProduct.price;
      message = [
        'Assalam-o-Alaikum EHSAN COLLECTION, I would like to inquire about this item:',
        `Product Name: ${activeProduct.name}`,
        `Product Price: ${formatPKR(effectivePrice)}`,
        `Product Link: ${productUrl}`,
      ].join('\n');
    } else {
      message = `Assalam-o-Alaikum EHSAN COLLECTION, I would like to inquire about this product: ${productUrl}`;
    }
  }

  const href = buildWhatsAppUrl(phone, message);

  const isPdp = path.startsWith('/product/');

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.25 }}
      className={`fixed right-4 sm:right-6 z-40 group ${
        isPdp ? 'bottom-24 lg:bottom-6' : 'bottom-5 sm:bottom-6'
      }`}
    >
      {/* Subtle Desktop Hover Label */}
      <span
        aria-hidden="true"
        className="pointer-events-none hidden md:inline-block absolute right-16 top-1/2 -translate-y-1/2 bg-[#650B19] text-[#F8E8C8] text-xs font-medium px-3 py-1.5 rounded-md shadow-lg border border-[#C99A35]/60 whitespace-nowrap opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200"
      >
        Chat on WhatsApp
      </span>

      <motion.a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat with EHSAN COLLECTION on WhatsApp"
        animate={{ y: [0, -4, 0] }}
        transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
        whileHover={{ scale: 1.07 }}
        whileTap={{ scale: 0.96 }}
        className="w-14 h-14 rounded-full bg-[#25D366] hover:bg-[#128C7E] text-white flex items-center justify-center shadow-xl ring-2 ring-white/95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#128C7E] transition-colors"
      >
        {/* Official WhatsApp SVG Glyph */}
        <svg
          viewBox="0 0 32 32"
          width="28"
          height="28"
          fill="currentColor"
          aria-hidden="true"
          className="text-white"
        >
          <path d="M16.004 2.667C8.64 2.667 2.667 8.64 2.667 16.004c0 2.353.615 4.65 1.784 6.673L2.56 29.59l7.088-1.859a13.27 13.27 0 0 0 6.356 1.61h.006c7.363 0 13.337-5.973 13.337-13.337 0-3.562-1.387-6.912-3.907-9.431a13.25 13.25 0 0 0-9.436-3.906zm7.766 18.899c-.327.92-1.908 1.76-2.642 1.869-.673.1-1.525.143-2.46-.154-.568-.18-1.298-.42-2.235-.824-3.93-1.696-6.498-5.654-6.694-5.915-.196-.261-1.598-2.126-1.598-4.055 0-1.93 1.01-2.878 1.368-3.27.359-.392.783-.49 1.044-.49.261 0 .522.002.75.013.241.012.564-.092.882.673.327.783 1.11 2.712 1.208 2.908.098.196.163.425.032.686-.13.261-.196.425-.392.654-.196.228-.412.51-.588.685-.196.196-.4.408-.172.8.229.392 1.016 1.676 2.182 2.715 1.498 1.335 2.761 1.749 3.153 1.945.392.196.621.163.849-.098.229-.261.98-1.142 1.241-1.534.261-.392.523-.326.882-.196.359.131 2.286 1.078 2.678 1.274.392.196.653.294.75.458.098.163.098.946-.229 1.866z" />
        </svg>
      </motion.a>
    </motion.div>
  );
}
