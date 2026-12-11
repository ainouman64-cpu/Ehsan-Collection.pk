import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Image as ImageIcon,
  Layers,
  Menu,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatShortDate } from '../../lib/format';
import type {
  CollectionConfig,
  HeaderConfig,
  HeaderNavItem,
  HeroSlide,
  HomepageSectionConfig,
  SeoSettings,
  StoreSettings,
  WebsitePage,
} from '../../types';
import { CARD_CLS, fileToDataUrl, INPUT_CLS, SUBCARD_CLS, TH_CLS } from './adminUtils';

// ============================================================================
// 1. HOMEPAGE BUILDER TAB
// ============================================================================
export function AdminHomepageTab({
  settings,
  canEdit = true,
  onRefresh,
  onNotify,
}: {
  settings: StoreSettings;
  canEdit?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [slides, setSlides] = useState<HeroSlide[]>(settings.heroSlides || []);
  const [sections, setSections] = useState<HomepageSectionConfig[]>(
    [...(settings.homepageSections || [])].sort((a, b) => a.displayOrder - b.displayOrder),
  );
  const [homepageBg, setHomepageBg] = useState<string>(settings.homepageBackground || '#FFFFFF');
  const [footerBg, setFooterBg] = useState<string>(settings.footerBackground || '');
  const [promoBanner, setPromoBanner] = useState(settings.promoBanner);
  const [footerContent, setFooterContent] = useState(settings.footerContent);
  const [previewMode, setPreviewMode] = useState(false);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [saving, setSaving] = useState(false);
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const [uploadingPromo, setUploadingPromo] = useState(false);
  const [deletingSlideIdx, setDeletingSlideIdx] = useState<number | null>(null);
  const [errorBanner, setErrorBanner] = useState('');

  useEffect(() => {
    setSlides(settings.heroSlides || []);
    setSections(
      [...(settings.homepageSections || [])].sort((a, b) => a.displayOrder - b.displayOrder),
    );
    setHomepageBg(settings.homepageBackground || '#FFFFFF');
    setFooterBg(settings.footerBackground || '');
    setPromoBanner(settings.promoBanner);
    setFooterContent(settings.footerContent);
  }, [settings]);

  const handleSlideUpload = async (idx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingIdx(idx);
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await apiRequest<{ url: string }>('/api/admin/upload', {
        method: 'POST',
        authMode: 'admin',
        body: JSON.stringify({ dataUrl, category: 'banner', alt: slides[idx]?.alt || file.name }),
      });
      const next = [...slides];
      next[idx] = { ...next[idx], imageUrl: res.url };
      setSlides(next);
      onNotify(`Uploaded slide ${idx + 1} image.`);
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setUploadingIdx(null);
      e.target.value = '';
    }
  };

  const handlePromoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPromo(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await apiRequest<{ url: string }>('/api/admin/upload', {
        method: 'POST',
        authMode: 'admin',
        body: JSON.stringify({ dataUrl, category: 'banner', alt: 'Homepage Promo Banner' }),
      });
      setPromoBanner((prev) => ({ ...prev, imageUrl: res.url }));
      onNotify('Promotional banner image uploaded.');
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setUploadingPromo(false);
      e.target.value = '';
    }
  };

  const addSlide = () => {
    setSlides((prev) => [
      ...prev,
      {
        id: `slide-${Date.now()}`,
        imageUrl: '/src/assets/images/hero_ehsan_luxury_1794846850587.jpg',
        alt: 'EHSAN COLLECTION Editorial Campaign',
        targetPath: '/shop',
        heading: '',
        subtitle: '',
        buttonText: 'SHOP NOW',
        enabled: true,
        displayOrder: prev.length + 1,
      },
    ]);
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= slides.length) return;
    const next = [...slides];
    [next[idx], next[target]] = [next[target], next[idx]];
    setSlides(next.map((s, i) => ({ ...s, displayOrder: i + 1 })));
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sections.length) return;
    const next = [...sections];
    [next[idx], next[target]] = [next[target], next[idx]];
    setSections(next.map((s, i) => ({ ...s, displayOrder: i + 1 })));
  };

  const handlePublish = async () => {
    setSaving(true);
    setErrorBanner('');
    try {
      await apiRequest('/api/admin/homepage', {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify({
          heroSlides: slides.map((s, i) => ({ ...s, displayOrder: i + 1 })),
          homepageSections: sections.map((s, i) => ({ ...s, displayOrder: i + 1 })),
          homepageBackground: homepageBg,
          footerBackground: footerBg,
          promoBanner,
          footerContent,
        }),
      });
      await onRefresh();
      onNotify('Homepage layout, banners & theme published live.');
    } catch (err: unknown) {
      const msg = (err as Error).message || 'Could not publish homepage layout.';
      setErrorBanner(msg);
      onNotify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {errorBanner && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {errorBanner}
          </span>
          <button
            type="button"
            onClick={handlePublish}
            disabled={saving}
            className="px-3 py-1 rounded bg-rose-700 text-white font-semibold shrink-0"
          >
            Retry
          </button>
        </div>
      )}
      <div className={`${CARD_CLS} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h3 className="font-serif text-xl font-semibold">Homepage Structure &amp; Campaign Manager</h3>
          <p className="text-xs text-[#111111]/65">
            Manage hero slides, homepage &amp; footer theme, promotional announcements, and live storefront preview.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setPreviewMode((p) => !p)}
            className="px-4 py-2 rounded-xl border border-[#EAE7E1] bg-[#F8F5EF] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#C69A43] cursor-pointer"
          >
            {previewMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5 text-[#C69A43]" />}
            {previewMode ? 'Back to Editor' : 'Preview Website'}
          </button>
          {canEdit && (
            <button
              type="button"
              disabled={saving}
              onClick={handlePublish}
              className="px-5 py-2 rounded-xl bg-[#111111] hover:bg-[#222222] text-[#C69A43] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'PUBLISHING...' : 'SAVE & PUBLISH HOMEPAGE'}
            </button>
          )}
        </div>
      </div>

      {previewMode ? (
        <div className={`${CARD_CLS} p-6 space-y-5`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE7E1] pb-3">
            <div>
              <span className="text-xs uppercase tracking-widest font-semibold text-[#9E741E]">
                Interactive Storefront Preview ({sections.filter((s) => s.enabled).length} active sections · {slides.filter((s) => s.enabled !== false).length} slides)
              </span>
              <p className="text-[11px] text-[#111111]/60 mt-0.5">
                Shows live published storefront (even while Maintenance Mode is active). Click Save &amp; Publish first to inspect new changes.
              </p>
            </div>
            <div className="flex items-center gap-1.5 bg-[#F8F5EF] p-1 rounded-lg border border-[#EAE7E1]">
              <button
                type="button"
                onClick={() => setPreviewViewport('desktop')}
                className={`px-3 py-1 rounded text-xs font-medium ${previewViewport === 'desktop' ? 'bg-[#111111] text-[#C69A43]' : 'text-[#111111]/70'}`}
              >
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setPreviewViewport('mobile')}
                className={`px-3 py-1 rounded text-xs font-medium ${previewViewport === 'mobile' ? 'bg-[#111111] text-[#C69A43]' : 'text-[#111111]/70'}`}
              >
                Mobile
              </button>
            </div>
          </div>

          <div className="flex justify-center bg-[#F8F5EF] p-4 rounded-xl border border-[#EAE7E1]">
            <iframe
              src="/?preview=1"
              title="Live Website Preview"
              className={`bg-white rounded-xl border border-[#EAE7E1] shadow-lg transition-all ${
                previewViewport === 'mobile' ? 'w-[390px] h-[640px]' : 'w-full h-[640px]'
              }`}
            />
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#111111]/65">Section Sequence Outline</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {sections
                .filter((s) => s.enabled)
                .map((sec, idx) => (
                  <div key={sec.id} className={`${SUBCARD_CLS} p-3.5 flex items-center justify-between gap-4`}>
                    <div>
                      <span className="text-[10px] font-mono uppercase text-[#9E741E]">
                        #{idx + 1} · {sec.type}
                      </span>
                      <p className="font-serif text-base font-semibold">{sec.title}</p>
                      {sec.subtitle && <p className="text-xs text-[#111111]/65">{sec.subtitle}</p>}
                    </div>
                    {sec.ctaText && (
                      <span className="px-3 py-1 rounded bg-[#111111] text-[#C69A43] text-[11px] font-semibold shrink-0">
                        {sec.ctaText}
                      </span>
                    )}
                  </div>
                ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Hero Slides Builder */}
          <div className={`${CARD_CLS} p-5 space-y-4`}>
            <div className="flex items-center justify-between">
              <h4 className="font-serif text-xl font-semibold">Hero Campaign Slides</h4>
              {canEdit && (
                <button
                  type="button"
                  onClick={addSlide}
                  className="px-3.5 py-2 rounded-lg bg-[#111111] text-[#C69A43] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Slide
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {slides.map((slide, idx) => (
                <div key={slide.id} className={`${SUBCARD_CLS} p-4 space-y-3`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold font-mono text-[#650B19] dark:text-[#C99A35]">
                      SLIDE 0{idx + 1}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <label className="inline-flex items-center gap-1 text-xs cursor-pointer mr-2">
                        <input
                          type="checkbox"
                          checked={slide.enabled !== false}
                          onChange={(e) => {
                            const next = [...slides];
                            next[idx] = { ...slide, enabled: e.target.checked };
                            setSlides(next);
                          }}
                          className="accent-[#650B19]"
                        />
                        Enabled
                      </label>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveSlide(idx, -1)}
                        className="p-1 rounded border border-[#35180F]/15 dark:border-[#C99A35]/25 disabled:opacity-35"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === slides.length - 1}
                        onClick={() => moveSlide(idx, 1)}
                        className="p-1 rounded border border-[#35180F]/15 dark:border-[#C99A35]/25 disabled:opacity-35"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => setDeletingSlideIdx(idx)}
                          aria-label={`Delete Slide ${idx + 1}`}
                          className="p-1 text-red-600 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="relative aspect-[16/8] rounded-lg overflow-hidden bg-black/10">
                    <img src={slide.imageUrl} alt={slide.alt} className="w-full h-full object-cover object-top" />
                    <label className="absolute bottom-2 right-2 px-2.5 py-1.5 rounded bg-white/95 text-[#35180F] text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1">
                      <Upload className="w-3 h-3" />
                      {uploadingIdx === idx ? 'Uploading...' : 'Replace Image'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => handleSlideUpload(idx, e)}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={slide.heading || ''}
                      onChange={(e) => {
                        const next = [...slides];
                        next[idx] = { ...slide, heading: e.target.value };
                        setSlides(next);
                      }}
                      placeholder="Optional Heading Overlay"
                      className={`${INPUT_CLS} text-xs`}
                    />
                    <input
                      type="text"
                      value={slide.buttonText || ''}
                      onChange={(e) => {
                        const next = [...slides];
                        next[idx] = { ...slide, buttonText: e.target.value };
                        setSlides(next);
                      }}
                      placeholder="CTA Label (e.g. SHOP NOW)"
                      className={`${INPUT_CLS} text-xs`}
                    />
                    <input
                      type="text"
                      value={slide.targetPath}
                      onChange={(e) => {
                        const next = [...slides];
                        next[idx] = { ...slide, targetPath: e.target.value };
                        setSlides(next);
                      }}
                      placeholder="Target Route (/shop, /women)"
                      className={`${INPUT_CLS} text-xs font-mono`}
                    />
                    <input
                      type="text"
                      value={slide.alt}
                      onChange={(e) => {
                        const next = [...slides];
                        next[idx] = { ...slide, alt: e.target.value };
                        setSlides(next);
                      }}
                      placeholder="Accessibility Alt Text"
                      className={`${INPUT_CLS} text-xs`}
                    />
                    <div>
                      <label className="block text-[10px] text-[#35180F]/60 dark:text-[#F8E8C8]/60 mb-0.5">
                        Schedule Start (Optional)
                      </label>
                      <input
                        type="date"
                        value={slide.scheduleStart ? slide.scheduleStart.slice(0, 10) : ''}
                        onChange={(e) => {
                          const next = [...slides];
                          next[idx] = { ...slide, scheduleStart: e.target.value || undefined };
                          setSlides(next);
                        }}
                        className={`${INPUT_CLS} text-xs`}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#35180F]/60 dark:text-[#F8E8C8]/60 mb-0.5">
                        Schedule End (Optional)
                      </label>
                      <input
                        type="date"
                        value={slide.scheduleEnd ? slide.scheduleEnd.slice(0, 10) : ''}
                        onChange={(e) => {
                          const next = [...slides];
                          next[idx] = { ...slide, scheduleEnd: e.target.value || undefined };
                          setSlides(next);
                        }}
                        className={`${INPUT_CLS} text-xs`}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Storefront Sections Ordering & Content */}
          <div className={`${CARD_CLS} p-5 space-y-4`}>
            <h4 className="font-serif text-xl font-semibold">Homepage Sections Order &amp; Visibility</h4>
            <div className="space-y-3">
              {sections.map((sec, idx) => (
                <div key={sec.id} className={`${SUBCARD_CLS} p-4 flex flex-col lg:flex-row lg:items-center gap-4`}>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-xs w-6 text-[#C99A35]">0{idx + 1}</span>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSection(idx, -1)}
                      className="p-1.5 rounded border border-[#35180F]/15 dark:border-[#C99A35]/25 disabled:opacity-35"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === sections.length - 1}
                      onClick={() => moveSection(idx, 1)}
                      className="p-1.5 rounded border border-[#35180F]/15 dark:border-[#C99A35]/25 disabled:opacity-35"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer ml-1">
                      <input
                        type="checkbox"
                        checked={sec.enabled}
                        onChange={(e) => {
                          const next = [...sections];
                          next[idx] = { ...sec, enabled: e.target.checked };
                          setSections(next);
                        }}
                        className="accent-[#650B19]"
                      />
                      Visible
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1">
                    <input
                      type="text"
                      value={sec.title}
                      onChange={(e) => {
                        const next = [...sections];
                        next[idx] = { ...sec, title: e.target.value };
                        setSections(next);
                      }}
                      placeholder="Section Title"
                      className={`${INPUT_CLS} text-xs font-semibold`}
                    />
                    <input
                      type="text"
                      value={sec.subtitle || ''}
                      onChange={(e) => {
                        const next = [...sections];
                        next[idx] = { ...sec, subtitle: e.target.value };
                        setSections(next);
                      }}
                      placeholder="Subtitle / Tagline"
                      className={`${INPUT_CLS} text-xs`}
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={sec.ctaText || ''}
                        onChange={(e) => {
                          const next = [...sections];
                          next[idx] = { ...sec, ctaText: e.target.value };
                          setSections(next);
                        }}
                        placeholder="CTA Button Text"
                        className={`${INPUT_CLS} text-xs`}
                      />
                      <input
                        type="text"
                        value={sec.ctaPath || ''}
                        onChange={(e) => {
                          const next = [...sections];
                          next[idx] = { ...sec, ctaPath: e.target.value };
                          setSections(next);
                        }}
                        placeholder="/route"
                        className={`${INPUT_CLS} text-xs font-mono`}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Theme Colors, Promo Banner & Footer Appearance */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className={`${CARD_CLS} p-5 space-y-4`}>
              <h4 className="font-serif text-xl font-semibold">Homepage &amp; Footer Visual Theme</h4>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium mb-1">Homepage Surface Background</label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="color"
                      value={homepageBg.startsWith('#') && homepageBg.length === 7 ? homepageBg : '#FFFFFF'}
                      onChange={(e) => setHomepageBg(e.target.value)}
                      className="w-9 h-9 rounded border border-[#EAE7E1] cursor-pointer"
                    />
                    <input
                      type="text"
                      value={homepageBg}
                      onChange={(e) => setHomepageBg(e.target.value)}
                      placeholder="#FFFFFF"
                      className={`${INPUT_CLS} font-mono text-xs flex-1`}
                    />
                    <button
                      type="button"
                      onClick={() => setHomepageBg('#FFFFFF')}
                      className="px-2.5 py-1.5 rounded border border-[#EAE7E1] bg-white text-[11px]"
                    >
                      Pure White
                    </button>
                    <button
                      type="button"
                      onClick={() => setHomepageBg('#F8F5EF')}
                      className="px-2.5 py-1.5 rounded border border-[#EAE7E1] bg-[#F8F5EF] text-[11px]"
                    >
                      Luxury Cream
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-medium mb-1">Footer Background (CSS Color or Gradient)</label>
                  <input
                    type="text"
                    value={footerBg}
                    onChange={(e) => setFooterBg(e.target.value)}
                    placeholder="Leave empty for signature burgundy, or enter #111111"
                    className={`${INPUT_CLS} font-mono text-xs`}
                  />
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    <button
                      type="button"
                      onClick={() => setFooterBg('')}
                      className="px-2.5 py-1 rounded border border-[#EAE7E1] text-[11px]"
                    >
                      Default Atelier Gradient
                    </button>
                    <button
                      type="button"
                      onClick={() => setFooterBg('linear-gradient(180deg, #111111 0%, #1C1712 100%)')}
                      className="px-2.5 py-1 rounded bg-[#111111] text-[#C69A43] text-[11px]"
                    >
                      Obsidian Gold
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-medium mb-1">Footer Brand Blurb</label>
                  <textarea
                    rows={2}
                    value={footerContent.brandBlurb}
                    onChange={(e) => setFooterContent({ ...footerContent, brandBlurb: e.target.value })}
                    className={`${INPUT_CLS} text-xs`}
                  />
                </div>
              </div>
            </div>

            <div className={`${CARD_CLS} p-5 space-y-4`}>
              <h4 className="font-serif text-xl font-semibold">Announcement &amp; Promotional Banner</h4>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium mb-1">Top Announcement Ticker Text</label>
                  <input
                    type="text"
                    value={promoBanner.announcementText}
                    onChange={(e) => setPromoBanner({ ...promoBanner, announcementText: e.target.value })}
                    className={`${INPUT_CLS} text-xs`}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium mb-1">Promo Heading</label>
                    <input
                      type="text"
                      value={promoBanner.title}
                      onChange={(e) => setPromoBanner({ ...promoBanner, title: e.target.value })}
                      className={`${INPUT_CLS} text-xs`}
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Promo Subtitle</label>
                    <input
                      type="text"
                      value={promoBanner.subtitle}
                      onChange={(e) => setPromoBanner({ ...promoBanner, subtitle: e.target.value })}
                      className={`${INPUT_CLS} text-xs`}
                    />
                  </div>
                </div>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="block font-medium mb-1">Promo Image URL</label>
                    <input
                      type="text"
                      value={promoBanner.imageUrl}
                      onChange={(e) => setPromoBanner({ ...promoBanner, imageUrl: e.target.value })}
                      className={`${INPUT_CLS} font-mono text-xs`}
                    />
                  </div>
                  <label className="px-3.5 py-2 rounded-lg border border-[#EAE7E1] bg-[#F8F5EF] text-xs font-medium cursor-pointer shrink-0">
                    {uploadingPromo ? 'Uploading...' : 'Upload'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePromoUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {deletingSlideIdx !== null && slides[deletingSlideIdx] && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setDeletingSlideIdx(null)}
        >
          <div className={`${CARD_CLS} max-w-md w-full p-6 space-y-4`} onClick={(e) => e.stopPropagation()}>
            <h3 className="font-serif text-2xl font-semibold">Remove Hero Slide</h3>
            <p className="text-sm text-[#111111]/80">
              Remove <strong>{slides[deletingSlideIdx].heading || slides[deletingSlideIdx].alt || `Slide 0${deletingSlideIdx + 1}`}</strong> from your hero carousel? Click &ldquo;Save &amp; Publish Homepage&rdquo; afterwards to make it permanent.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingSlideIdx(null)}
                className="px-4 py-2 rounded-lg border border-[#EAE7E1] text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setSlides(slides.filter((_, i) => i !== deletingSlideIdx));
                  setDeletingSlideIdx(null);
                }}
                className="px-5 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold"
              >
                REMOVE SLIDE
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 2. WEBSITE PAGES CMS TAB
// ============================================================================
export function AdminPagesTab({
  pages,
  canCreate = true,
  canEdit = true,
  canDelete = true,
  onNavigate,
  onRefresh,
  onNotify,
}: {
  pages: WebsitePage[];
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  onNavigate: (path: string) => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [editing, setEditing] = useState<Partial<WebsitePage> | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<WebsitePage | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const openCreate = () => {
    setIsNew(true);
    setEditing({
      title: '',
      slug: '',
      kicker: 'EHSAN COLLECTION',
      content: '',
      sections: [{ heading: '', body: '' }],
      status: 'Published',
      seoTitle: '',
      seoDescription: '',
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const cleanedSections = (editing.sections || []).filter((s) => s.heading.trim() || s.body.trim());
      if (isNew) {
        await apiRequest('/api/admin/pages', {
          method: 'POST',
          authMode: 'admin',
          body: JSON.stringify({ ...editing, sections: cleanedSections }),
        });
        onNotify('CMS Page created.');
      } else {
        await apiRequest(`/api/admin/pages/${editing.id}`, {
          method: 'PUT',
          authMode: 'admin',
          body: JSON.stringify({ ...editing, sections: cleanedSections }),
        });
        onNotify('CMS Page updated.');
      }
      setEditing(null);
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const executeDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await apiRequest(`/api/admin/pages/${deleting.id}`, {
        method: 'DELETE',
        authMode: 'admin',
      });
      onNotify(`Deleted page "${deleting.title}".`, 'info');
      setDeleting(null);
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
        <p className="text-xs text-[#35180F]/65 dark:text-[#F8E8C8]/65">
          Manage editorial &amp; policy pages as well as custom storefront routes (`/page/:slug`).
        </p>
        {canCreate && (
          <button
            type="button"
            onClick={openCreate}
            className="px-5 py-2.5 bg-[#111111] hover:bg-[#222222] text-[#C69A43] rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> CREATE CUSTOM PAGE
          </button>
        )}
      </div>

      <div className={`${CARD_CLS} overflow-x-auto`}>
        <table className="w-full text-left text-sm">
          <thead className={TH_CLS}>
            <tr>
              <th className="py-3.5 px-4">Page Title</th>
              <th className="py-3.5 px-4">Route Slug</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4">Last Updated</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#35180F]/10 dark:divide-[#C99A35]/15">
            {pages.map((pg) => {
              const targetHref =
                pg.slug === 'about'
                  ? '/about'
                  : pg.slug === 'contact'
                    ? '/contact'
                    : pg.slug.startsWith('policy/')
                      ? `/${pg.slug}`
                      : `/page/${pg.slug}`;
              return (
                <tr key={pg.id} className="hover:bg-[#FFF5E4]/60 dark:hover:bg-[#140E0D]/70">
                  <td className="py-3 px-4">
                    <span className="font-medium inline-flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#C99A35]" />
                      {pg.title}
                    </span>
                    {pg.isSystemDefault && (
                      <span className="ml-2 text-[10px] font-mono uppercase text-[#35180F]/55 dark:text-[#F8E8C8]/55">
                        System Default
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs">{targetHref}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded border text-xs font-semibold ${
                        pg.status === 'Published'
                          ? 'border-[#650B19]/30 text-[#650B19] dark:text-[#C99A35] dark:border-[#C99A35]/35'
                          : 'border-[#35180F]/20 text-[#35180F]/55 dark:text-[#F8E8C8]/55'
                      }`}
                    >
                      {pg.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs text-[#35180F]/65 dark:text-[#F8E8C8]/65">
                    {formatShortDate(pg.updatedAt)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigate(targetHref)}
                        title="Open Storefront Page"
                        className="p-1.5 text-[#35180F]/65 dark:text-[#F8E8C8]/70 hover:text-[#650B19]"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsNew(false);
                            setEditing({ ...pg, sections: pg.sections ? [...pg.sections] : [] });
                          }}
                          className="p-1.5 text-[#35180F]/70 dark:text-[#F8E8C8]/75 hover:text-[#650B19]"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          disabled={pg.isSystemDefault}
                          title={pg.isSystemDefault ? 'Core system page cannot be deleted' : 'Delete page'}
                          onClick={() => setDeleting(pg)}
                          className="p-1.5 text-[#35180F]/45 dark:text-[#F8E8C8]/45 hover:text-red-700 disabled:opacity-25 disabled:cursor-not-allowed"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className={`${CARD_CLS} max-w-3xl w-full p-6 space-y-4 max-h-[92vh] overflow-y-auto`}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#35180F]/10 dark:border-[#C99A35]/20">
              <h3 className="font-serif text-2xl font-semibold">
                {isNew ? 'Create Storefront Page' : `Edit ${editing.title}`}
              </h3>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Page Title *</label>
                <input
                  type="text"
                  required
                  value={editing.title || ''}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">URL Slug *</label>
                <input
                  type="text"
                  disabled={!isNew && Boolean(editing.isSystemDefault)}
                  value={editing.slug || ''}
                  onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                  placeholder="custom-lookbook-guide"
                  className={`${INPUT_CLS} font-mono text-xs disabled:opacity-60`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Status</label>
                <select
                  value={editing.status || 'Published'}
                  onChange={(e) =>
                    setEditing({ ...editing, status: e.target.value as 'Published' | 'Draft' })
                  }
                  className={INPUT_CLS}
                >
                  <option value="Published">Published</option>
                  <option value="Draft">Draft</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Editorial Kicker</label>
              <input
                type="text"
                value={editing.kicker || ''}
                onChange={(e) => setEditing({ ...editing, kicker: e.target.value })}
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Main Page Body Copy</label>
              <textarea
                rows={4}
                value={editing.content || ''}
                onChange={(e) => setEditing({ ...editing, content: e.target.value })}
                className={INPUT_CLS}
              />
            </div>

            <div className={`${SUBCARD_CLS} p-4 space-y-3`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Content Sections</span>
                <button
                  type="button"
                  onClick={() =>
                    setEditing({
                      ...editing,
                      sections: [...(editing.sections || []), { heading: '', body: '' }],
                    })
                  }
                  className="px-3 py-1 rounded bg-[#650B19] text-[#F8E8C8] text-xs font-medium"
                >
                  + Add Section
                </button>
              </div>
              {(editing.sections || []).map((sec, idx) => (
                <div key={idx} className="space-y-2 p-3 rounded bg-white dark:bg-[#1E1514] border border-[#35180F]/10 dark:border-[#C99A35]/20">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={sec.heading}
                      onChange={(e) => {
                        const next = [...(editing.sections || [])];
                        next[idx] = { ...sec, heading: e.target.value };
                        setEditing({ ...editing, sections: next });
                      }}
                      placeholder="Section Heading"
                      className={`${INPUT_CLS} text-xs font-semibold`}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          sections: (editing.sections || []).filter((_, i) => i !== idx),
                        })
                      }
                      className="text-red-600 p-1"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={sec.body}
                    onChange={(e) => {
                      const next = [...(editing.sections || [])];
                      next[idx] = { ...sec, body: e.target.value };
                      setEditing({ ...editing, sections: next });
                    }}
                    placeholder="Section text..."
                    className={`${INPUT_CLS} text-xs`}
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">SEO Title</label>
                <input
                  type="text"
                  value={editing.seoTitle || ''}
                  onChange={(e) => setEditing({ ...editing, seoTitle: e.target.value })}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">SEO Meta Description</label>
                <input
                  type="text"
                  value={editing.seoDescription || ''}
                  onChange={(e) => setEditing({ ...editing, seoDescription: e.target.value })}
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-[#35180F]/10 dark:border-[#C99A35]/20">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg border border-[#35180F]/20 dark:border-[#C99A35]/30 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2 bg-[#650B19] text-[#F8E8C8] rounded-lg text-xs font-semibold"
              >
                {saving ? 'SAVING...' : 'SAVE PAGE'}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleting && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => !deleteBusy && setDeleting(null)}
        >
          <div className={`${CARD_CLS} max-w-md w-full p-6 space-y-4`} onClick={(e) => e.stopPropagation()}>
            <h3 className="font-serif text-2xl font-semibold">Delete Custom Page</h3>
            <p className="text-sm">
              Permanently remove <strong>{deleting.title}</strong> (`/page/{deleting.slug}`)? Any navigation or footer links pointing to this page will be removed automatically.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setDeleting(null)}
                className="px-4 py-2 rounded-lg border border-[#35180F]/20 dark:border-[#C99A35]/30 text-xs disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={executeDelete}
                className="px-5 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {deleteBusy ? 'DELETING...' : 'DELETE PAGE'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 3. SEO MANAGEMENT TAB
// ============================================================================
export function AdminSeoTab({
  seo,
  canEdit = true,
  onRefresh,
  onNotify,
}: {
  seo: SeoSettings;
  canEdit?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [form, setForm] = useState<SeoSettings>(seo);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setForm(seo);
  }, [seo]);

  const handleOgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await apiRequest<{ url: string }>('/api/admin/upload', {
        method: 'POST',
        authMode: 'admin',
        body: JSON.stringify({ dataUrl, category: 'banner', alt: 'Store OpenGraph Banner' }),
      });
      setForm({ ...form, ogImage: res.url });
      onNotify('OpenGraph image uploaded.');
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/admin/seo', {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify(form),
      });
      await onRefresh();
      onNotify('Global SEO settings, meta tags, and robots rules updated.');
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      <div className={`${CARD_CLS} p-6 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-serif text-xl font-semibold">Global Search Engine &amp; Social Metadata</h3>
            <p className="text-xs text-[#35180F]/65 dark:text-[#F8E8C8]/65">
              Controls document titles, OpenGraph cards, dynamic `/sitemap.xml`, and `/robots.txt`.
            </p>
          </div>
          <div className="flex gap-2 text-xs">
            <a
              href="/robots.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded border border-[#35180F]/20 dark:border-[#C99A35]/30 inline-flex items-center gap-1 hover:border-[#650B19]"
            >
              <Globe className="w-3.5 h-3.5" /> View robots.txt
            </a>
            <a
              href="/sitemap.xml"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded border border-[#35180F]/20 dark:border-[#C99A35]/30 inline-flex items-center gap-1 hover:border-[#650B19]"
            >
              <Globe className="w-3.5 h-3.5" /> View sitemap.xml
            </a>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">Homepage Meta Title</label>
          <input
            type="text"
            value={form.homeTitle}
            onChange={(e) => setForm({ ...form, homeTitle: e.target.value })}
            className={INPUT_CLS}
          />
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">Homepage Meta Description</label>
          <textarea
            rows={2}
            value={form.homeDescription}
            onChange={(e) => setForm({ ...form, homeDescription: e.target.value })}
            className={INPUT_CLS}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Canonical Base URL</label>
            <input
              type="url"
              value={form.canonicalBaseUrl}
              onChange={(e) => setForm({ ...form, canonicalBaseUrl: e.target.value })}
              placeholder="https://ehsancollection.pk"
              className={`${INPUT_CLS} font-mono text-xs`}
            />
          </div>
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className="block text-xs font-medium mb-1">Default OG Social Image</label>
              <input
                type="text"
                value={form.ogImage}
                onChange={(e) => setForm({ ...form, ogImage: e.target.value })}
                className={`${INPUT_CLS} font-mono text-xs`}
              />
            </div>
            <label className="px-3.5 py-2 rounded-lg border border-[#35180F]/20 dark:border-[#C99A35]/30 text-xs font-medium cursor-pointer shrink-0">
              {uploading ? '...' : 'Upload'}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleOgUpload} className="hidden" />
            </label>
          </div>
        </div>

        <div className={`${SUBCARD_CLS} p-4 space-y-2`}>
          <p className="text-[11px] uppercase tracking-wider text-[#C99A35] font-semibold">
            Google Search Preview
          </p>
          <p className="text-base font-medium text-[#1a0dab] dark:text-[#8ab4f8]">
            {form.homeTitle || 'EHSAN COLLECTION'}
          </p>
          <p className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
            {form.canonicalBaseUrl || 'https://ehsancollection.pk'}
          </p>
          <p className="text-xs text-[#35180F]/75 dark:text-[#F8E8C8]/75">
            {form.homeDescription}
          </p>
        </div>

        <div className="flex flex-wrap gap-6 pt-2 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.robotsIndex}
              onChange={(e) => setForm({ ...form, robotsIndex: e.target.checked })}
              className="accent-[#650B19]"
            />
            Allow Search Engine Indexing (index)
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.robotsFollow}
              onChange={(e) => setForm({ ...form, robotsFollow: e.target.checked })}
              className="accent-[#650B19]"
            />
            Allow Link Crawling (follow)
          </label>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">Custom robots.txt Rules (Optional)</label>
          <textarea
            rows={3}
            value={form.robotsCustom || ''}
            onChange={(e) => setForm({ ...form, robotsCustom: e.target.value })}
            placeholder="Disallow: /admin"
            className={`${INPUT_CLS} font-mono text-xs`}
          />
        </div>

        {canEdit && (
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 bg-[#111111] hover:bg-[#222222] text-[#C69A43] rounded-xl text-xs font-semibold cursor-pointer"
          >
            {saving ? 'SAVING SEO...' : 'SAVE SEO SETTINGS'}
          </button>
        )}
      </div>
    </form>
  );
}

// ============================================================================
// 4. HEADER & NAVIGATION EDITOR TAB
// ============================================================================
const DEFAULT_HEADER_CONFIG: HeaderConfig = {
  showAnnouncement: true,
  showSearch: true,
  showAccount: true,
  showWishlist: true,
  showCart: true,
  layout: 'centered',
  navItems: [],
};

export function AdminHeaderNavTab({
  settings,
  collections,
  pages,
  canEdit = true,
  onRefresh,
  onNotify,
}: {
  settings: StoreSettings;
  collections: CollectionConfig[];
  pages: WebsitePage[];
  canEdit?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [headerCfg, setHeaderCfg] = useState<HeaderConfig>(settings.headerConfig || DEFAULT_HEADER_CONFIG);
  const [announcementText, setAnnouncementText] = useState(settings.promoBanner?.announcementText || '');
  const [saving, setSaving] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');
  const [deletingItem, setDeletingItem] = useState<HeaderNavItem | null>(null);

  useEffect(() => {
    setHeaderCfg(settings.headerConfig || DEFAULT_HEADER_CONFIG);
    setAnnouncementText(settings.promoBanner?.announcementText || '');
  }, [settings]);

  const sortedItems = [...(headerCfg.navItems || [])].sort((a, b) => a.displayOrder - b.displayOrder);

  const addNavItem = (label = '', to = '/shop') => {
    const nextItem: HeaderNavItem = {
      id: `nav-${Date.now()}`,
      label,
      to,
      enabled: true,
      displayOrder: sortedItems.length + 1,
      highlight: false,
    };
    setHeaderCfg({ ...headerCfg, navItems: [...sortedItems, nextItem] });
  };

  const updateNavItem = (id: string, patch: Partial<HeaderNavItem>) => {
    setHeaderCfg({
      ...headerCfg,
      navItems: sortedItems.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    });
  };

  const moveNavItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sortedItems.length) return;
    const next = [...sortedItems];
    [next[idx], next[target]] = [next[target], next[idx]];
    setHeaderCfg({
      ...headerCfg,
      navItems: next.map((item, i) => ({ ...item, displayOrder: i + 1 })),
    });
  };

  const handleSave = async () => {
    const cleanItems = sortedItems
      .filter((i) => i.label.trim() && i.to.trim())
      .map((item, i) => ({ ...item, label: item.label.trim(), to: item.to.trim(), displayOrder: i + 1 }));

    setSaving(true);
    setErrorBanner('');
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify({
          headerConfig: { ...headerCfg, navItems: cleanItems },
          promoBanner: { ...settings.promoBanner, announcementText },
        }),
      });
      await onRefresh();
      onNotify('Header layout, icons, announcement bar & navigation menu saved live.');
    } catch (err: unknown) {
      const msg = (err as Error).message || 'Could not save Header & Navigation configuration.';
      setErrorBanner(msg);
      onNotify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {errorBanner && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {errorBanner}
          </span>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-3 py-1 rounded bg-rose-700 text-white font-semibold shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      <div className={`${CARD_CLS} p-5 flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <h3 className="font-serif text-xl font-semibold flex items-center gap-2">
            <Menu className="w-5 h-5 text-[#C69A43]" />
            Header Layout, Icons &amp; Navigation Menu
          </h3>
          <p className="text-xs text-[#111111]/65 mt-0.5">
            Control top announcement visibility, header bar alignment, utility icons, and storefront navigation links.
          </p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setHeaderCfg(settings.headerConfig || DEFAULT_HEADER_CONFIG);
                setAnnouncementText(settings.promoBanner?.announcementText || '');
              }}
              className="px-4 py-2 rounded-xl border border-[#EAE7E1] text-xs font-medium inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="px-5 py-2 rounded-xl bg-[#111111] hover:bg-[#222222] text-[#C69A43] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'SAVING HEADER...' : 'SAVE HEADER & NAVIGATION'}
            </button>
          </div>
        )}
      </div>

      {/* Announcement & Utility Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className={`${CARD_CLS} p-5 space-y-4`}>
          <h4 className="font-serif text-lg font-semibold">Announcement Bar &amp; Layout</h4>
          <label className="flex items-center justify-between p-3 rounded-xl bg-[#F8F5EF] border border-[#EAE7E1] text-xs font-medium cursor-pointer">
            <span>Show Top Announcement Strip</span>
            <input
              type="checkbox"
              checked={headerCfg.showAnnouncement}
              onChange={(e) => setHeaderCfg({ ...headerCfg, showAnnouncement: e.target.checked })}
              className="accent-[#111111]"
            />
          </label>
          <div>
            <label className="block text-xs font-medium mb-1">Announcement Ticker Text</label>
            <input
              type="text"
              value={announcementText}
              onChange={(e) => setAnnouncementText(e.target.value)}
              placeholder="FREE DELIVERY ACROSS PAKISTAN — ON ORDERS ABOVE PKR 5,000"
              className={`${INPUT_CLS} text-xs`}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">Header Bar Alignment</label>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { id: 'centered', label: 'Centered Logo & Nav' },
                  { id: 'classic', label: 'Classic Left-Aligned Logo' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setHeaderCfg({ ...headerCfg, layout: opt.id })}
                  className={`px-3 py-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                    headerCfg.layout === opt.id
                      ? 'bg-[#111111] text-[#C69A43] border-[#111111]'
                      : 'bg-white border-[#EAE7E1] text-[#111111]/75 hover:border-[#C69A43]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className={`${CARD_CLS} p-5 space-y-4`}>
          <h4 className="font-serif text-lg font-semibold">Header Action Icons Visibility</h4>
          <p className="text-xs text-[#111111]/60">
            Show or hide search, admin account access, wishlist, and shopping cart icons in the live navigation bar.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {(
              [
                { key: 'showSearch', label: 'Search Drawer Icon' },
                { key: 'showAccount', label: 'Admin Account Icon' },
                { key: 'showWishlist', label: 'Wishlist Heart Icon' },
                { key: 'showCart', label: 'Shopping Bag Icon' },
              ] as const
            ).map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between p-3 rounded-xl bg-[#F8F5EF] border border-[#EAE7E1] font-medium cursor-pointer"
              >
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={headerCfg[item.key]}
                  onChange={(e) => setHeaderCfg({ ...headerCfg, [item.key]: e.target.checked })}
                  className="accent-[#111111]"
                />
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* Navigation Menu Links Editor */}
      <div className={`${CARD_CLS} p-5 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="font-serif text-lg font-semibold">Primary Navigation Links</h4>
            <p className="text-xs text-[#111111]/60">
              Add, rename, reorder, highlight, toggle visibility, or remove links shown in the header menu.
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => addNavItem('New Link', '/shop')}
              className="px-4 py-2 rounded-xl bg-[#111111] text-[#C69A43] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Menu Link
            </button>
          )}
        </div>

        {/* Quick Link Presets from Collections & CMS Pages */}
        {canEdit && (
          <div className={`${SUBCARD_CLS} p-3 space-y-2`}>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9E741E]">
              Quick-Add From Active Collections &amp; Published Pages
            </p>
            <div className="flex flex-wrap gap-1.5">
              {collections
                .filter((c) => c.isActive)
                .map((c) => {
                  const route =
                    c.slug === 'men'
                      ? '/men'
                      : c.slug === 'women'
                        ? '/women'
                        : c.slug === 'all-products'
                          ? '/shop'
                          : `/collection/${c.slug}`;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => addNavItem(c.name, route)}
                      className="px-2.5 py-1 rounded border border-[#EAE7E1] bg-white hover:border-[#C69A43] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Layers className="w-3 h-3 text-[#C69A43]" /> + {c.name}
                    </button>
                  );
                })}
              {pages
                .filter((p) => p.status === 'Published')
                .map((pg) => {
                  const route =
                    pg.slug === 'about'
                      ? '/about'
                      : pg.slug === 'contact'
                        ? '/contact'
                        : pg.slug.startsWith('policy/')
                          ? `/${pg.slug}`
                          : `/page/${pg.slug}`;
                  return (
                    <button
                      key={pg.id}
                      type="button"
                      onClick={() => addNavItem(pg.title, route)}
                      className="px-2.5 py-1 rounded border border-[#EAE7E1] bg-white hover:border-[#C69A43] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FileText className="w-3 h-3 text-[#9E741E]" /> + {pg.title}
                    </button>
                  );
                })}
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          {sortedItems.length === 0 ? (
            <div className={`${SUBCARD_CLS} p-8 text-center text-xs text-[#111111]/60`}>
              No navigation links configured. Click &ldquo;Add Menu Link&rdquo; above.
            </div>
          ) : (
            sortedItems.map((item, idx) => (
              <div
                key={item.id}
                className={`${SUBCARD_CLS} p-3.5 flex flex-col lg:flex-row lg:items-center gap-3`}
              >
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono text-xs w-6 text-[#9E741E]">0{idx + 1}</span>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveNavItem(idx, -1)}
                    aria-label={`Move ${item.label} up`}
                    className="p-1.5 rounded border border-[#EAE7E1] bg-white disabled:opacity-30"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === sortedItems.length - 1}
                    onClick={() => moveNavItem(idx, 1)}
                    aria-label={`Move ${item.label} down`}
                    className="p-1.5 rounded border border-[#EAE7E1] bg-white disabled:opacity-30"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-1">
                  <input
                    type="text"
                    value={item.label}
                    onChange={(e) => updateNavItem(item.id, { label: e.target.value })}
                    placeholder="Menu Label (e.g. Women)"
                    className={`${INPUT_CLS} text-xs font-semibold`}
                  />
                  <input
                    type="text"
                    value={item.to}
                    onChange={(e) => updateNavItem(item.id, { to: e.target.value })}
                    placeholder="/women or /collection/ready-made"
                    className={`${INPUT_CLS} text-xs font-mono`}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0 text-xs">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(item.highlight)}
                      onChange={(e) => updateNavItem(item.id, { highlight: e.target.checked })}
                      className="accent-[#111111]"
                    />
                    <span>Highlight Badge</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.enabled}
                      onChange={(e) => updateNavItem(item.id, { enabled: e.target.checked })}
                      className="accent-[#111111]"
                    />
                    <span>Visible</span>
                  </label>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setDeletingItem(item)}
                      aria-label={`Delete ${item.label}`}
                      className="p-1.5 rounded border border-[#EAE7E1] text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {deletingItem && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setDeletingItem(null)}
        >
          <div className={`${CARD_CLS} max-w-md w-full p-6 space-y-4`} onClick={(e) => e.stopPropagation()}>
            <h3 className="font-serif text-2xl font-semibold">Delete Navigation Link</h3>
            <p className="text-sm text-[#111111]/80">
              Remove <strong>{deletingItem.label || 'this menu item'}</strong> (<code>{deletingItem.to}</code>) from your header menu? Click &ldquo;Save Header &amp; Navigation&rdquo; afterwards to publish.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingItem(null)}
                className="px-4 py-2 rounded-lg border border-[#EAE7E1] text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setHeaderCfg({
                    ...headerCfg,
                    navItems: sortedItems.filter((i) => i.id !== deletingItem.id),
                  });
                  setDeletingItem(null);
                }}
                className="px-5 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold"
              >
                DELETE LINK
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 5. DEDICATED BANNER & HERO CAMPAIGN MANAGEMENT TAB
// ============================================================================
export function AdminBannersTab({
  settings,
  canEdit = true,
  onRefresh,
  onNotify,
}: {
  settings: StoreSettings;
  canEdit?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [slides, setSlides] = useState<HeroSlide[]>(settings.heroSlides || []);
  const [heroBanner, setHeroBanner] = useState(settings.heroBanner);
  const [promoBanner, setPromoBanner] = useState(settings.promoBanner);
  const [saving, setSaving] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<string | null>(null);
  const [deletingSlideIdx, setDeletingSlideIdx] = useState<number | null>(null);
  const [errorBanner, setErrorBanner] = useState('');

  useEffect(() => {
    setSlides(settings.heroSlides || []);
    setHeroBanner(settings.heroBanner);
    setPromoBanner(settings.promoBanner);
  }, [settings]);

  const uploadBannerAsset = async (
    targetKey: string,
    file: File,
    onDone: (url: string) => void,
    alt: string,
  ) => {
    setUploadingTarget(targetKey);
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await apiRequest<{ url: string }>('/api/admin/upload', {
        method: 'POST',
        authMode: 'admin',
        body: JSON.stringify({ dataUrl, category: 'banner', alt }),
      });
      onDone(res.url);
      onNotify('Banner image uploaded. Click Save Banners to publish live.');
    } catch (err: unknown) {
      onNotify((err as Error).message || 'Upload failed.', 'error');
    } finally {
      setUploadingTarget(null);
    }
  };

  const addSlide = () => {
    setSlides((prev) => [
      ...prev,
      {
        id: `slide-${Date.now()}`,
        imageUrl: '/src/assets/images/hero_ehsan_luxury_1794846850587.jpg',
        alt: 'EHSAN COLLECTION Editorial Campaign',
        targetPath: '/shop',
        heading: '',
        subtitle: '',
        buttonText: 'SHOP NOW',
        enabled: true,
        displayOrder: prev.length + 1,
      },
    ]);
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= slides.length) return;
    const next = [...slides];
    [next[idx], next[target]] = [next[target], next[idx]];
    setSlides(next.map((s, i) => ({ ...s, displayOrder: i + 1 })));
  };

  const handleSaveBanners = async () => {
    setSaving(true);
    setErrorBanner('');
    try {
      await apiRequest('/api/admin/homepage', {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify({
          heroSlides: slides.map((s, i) => ({ ...s, displayOrder: i + 1 })),
          heroBanner,
          promoBanner,
        }),
      });
      await onRefresh();
      onNotify('All storefront hero slides, promotional banners & fallback banners saved live.');
    } catch (err: unknown) {
      const msg = (err as Error).message || 'Failed to save banners.';
      setErrorBanner(msg);
      onNotify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {errorBanner && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {errorBanner}
          </span>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveBanners}
            className="px-3 py-1 rounded bg-rose-700 text-white font-semibold shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      <div className={`${CARD_CLS} p-5 flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <h3 className="font-serif text-xl font-semibold flex items-center gap-2">
            <ImageIcon className="w-5 h-5 text-[#C69A43]" />
            Banner &amp; Campaign Manager
          </h3>
          <p className="text-xs text-[#111111]/65 mt-0.5">
            Create, schedule, reorder, toggle, or permanently remove homepage hero banners and editorial promotional banners.
          </p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={addSlide}
              className="px-4 py-2 rounded-xl border border-[#EAE7E1] bg-[#F8F5EF] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#C69A43] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#C69A43]" /> Add Hero Slide
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveBanners}
              className="px-5 py-2 rounded-xl bg-[#111111] hover:bg-[#222222] text-[#C69A43] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'SAVING BANNERS...' : 'SAVE & PUBLISH BANNERS'}
            </button>
          </div>
        )}
      </div>

      {/* Hero Carousel Slides */}
      <div className={`${CARD_CLS} p-5 space-y-4`}>
        <h4 className="font-serif text-lg font-semibold">Homepage Hero Carousel Slides ({slides.length})</h4>
        {slides.length === 0 ? (
          <div className={`${SUBCARD_CLS} p-8 text-center text-xs text-[#111111]/65`}>
            All carousel slides removed. The storefront will display the Fallback Editorial Banner below unless you add a new slide.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {slides.map((slide, idx) => (
              <div key={slide.id} className={`${SUBCARD_CLS} p-4 space-y-3`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold font-mono text-[#9E741E]">SLIDE 0{idx + 1}</span>
                  <div className="flex items-center gap-1.5">
                    <label className="inline-flex items-center gap-1 text-xs cursor-pointer mr-2">
                      <input
                        type="checkbox"
                        checked={slide.enabled !== false}
                        onChange={(e) => {
                          const next = [...slides];
                          next[idx] = { ...slide, enabled: e.target.checked };
                          setSlides(next);
                        }}
                        className="accent-[#111111]"
                      />
                      Enabled
                    </label>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSlide(idx, -1)}
                      className="p-1 rounded border border-[#EAE7E1] bg-white disabled:opacity-35"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === slides.length - 1}
                      onClick={() => moveSlide(idx, 1)}
                      className="p-1 rounded border border-[#EAE7E1] bg-white disabled:opacity-35"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => setDeletingSlideIdx(idx)}
                        aria-label={`Delete Slide ${idx + 1}`}
                        className="p-1 text-red-600 hover:bg-red-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="relative aspect-[16/8] rounded-lg overflow-hidden bg-black/10">
                  <img src={slide.imageUrl} alt={slide.alt} className="w-full h-full object-cover object-top" />
                  <label className="absolute bottom-2 right-2 px-2.5 py-1.5 rounded bg-white/95 text-[#111111] text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1 shadow">
                    <Upload className="w-3 h-3" />
                    {uploadingTarget === `slide-${idx}` ? 'Uploading...' : 'Upload Image'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          uploadBannerAsset(
                            `slide-${idx}`,
                            f,
                            (url) => {
                              const next = [...slides];
                              next[idx] = { ...slide, imageUrl: url };
                              setSlides(next);
                            },
                            slide.alt || f.name,
                          );
                        }
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={slide.heading || ''}
                    onChange={(e) => {
                      const next = [...slides];
                      next[idx] = { ...slide, heading: e.target.value };
                      setSlides(next);
                    }}
                    placeholder="Optional Heading"
                    className={`${INPUT_CLS} text-xs`}
                  />
                  <input
                    type="text"
                    value={slide.buttonText || ''}
                    onChange={(e) => {
                      const next = [...slides];
                      next[idx] = { ...slide, buttonText: e.target.value };
                      setSlides(next);
                    }}
                    placeholder="Button Text (e.g. SHOP NOW)"
                    className={`${INPUT_CLS} text-xs`}
                  />
                  <input
                    type="text"
                    value={slide.subtitle || ''}
                    onChange={(e) => {
                      const next = [...slides];
                      next[idx] = { ...slide, subtitle: e.target.value };
                      setSlides(next);
                    }}
                    placeholder="Optional Subtitle"
                    className={`${INPUT_CLS} text-xs sm:col-span-2`}
                  />
                  <input
                    type="text"
                    value={slide.targetPath}
                    onChange={(e) => {
                      const next = [...slides];
                      next[idx] = { ...slide, targetPath: e.target.value };
                      setSlides(next);
                    }}
                    placeholder="Target Route (/shop, /women)"
                    className={`${INPUT_CLS} text-xs font-mono`}
                  />
                  <input
                    type="text"
                    value={slide.alt}
                    onChange={(e) => {
                      const next = [...slides];
                      next[idx] = { ...slide, alt: e.target.value };
                      setSlides(next);
                    }}
                    placeholder="Banner Alt Text"
                    className={`${INPUT_CLS} text-xs`}
                  />
                  <input
                    type="date"
                    value={slide.scheduleStart ? slide.scheduleStart.slice(0, 10) : ''}
                    onChange={(e) => {
                      const next = [...slides];
                      next[idx] = { ...slide, scheduleStart: e.target.value || undefined };
                      setSlides(next);
                    }}
                    aria-label="Schedule Start"
                    className={`${INPUT_CLS} text-xs`}
                  />
                  <input
                    type="date"
                    value={slide.scheduleEnd ? slide.scheduleEnd.slice(0, 10) : ''}
                    onChange={(e) => {
                      const next = [...slides];
                      next[idx] = { ...slide, scheduleEnd: e.target.value || undefined };
                      setSlides(next);
                    }}
                    aria-label="Schedule End"
                    className={`${INPUT_CLS} text-xs`}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Atelier Promo & Fallback Banners */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className={`${CARD_CLS} p-5 space-y-4`}>
          <h4 className="font-serif text-lg font-semibold">Atelier Promotional Banner</h4>
          <div className="relative aspect-[16/7] rounded-xl overflow-hidden bg-black/5 border border-[#EAE7E1]">
            <img src={promoBanner.imageUrl} alt={promoBanner.title} className="w-full h-full object-cover" />
            <label className="absolute bottom-2 right-2 px-3 py-1.5 rounded bg-white/95 text-[#111111] text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1 shadow">
              <Upload className="w-3 h-3" />
              {uploadingTarget === 'promo' ? 'Uploading...' : 'Replace Image'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    uploadBannerAsset(
                      'promo',
                      f,
                      (url) => setPromoBanner((prev) => ({ ...prev, imageUrl: url })),
                      promoBanner.title || 'Atelier Promotional Banner',
                    );
                  }
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
          </div>
          <div className="space-y-3 text-xs">
            <input
              type="text"
              value={promoBanner.title}
              onChange={(e) => setPromoBanner({ ...promoBanner, title: e.target.value })}
              placeholder="Promotional Section Heading"
              className={INPUT_CLS}
            />
            <textarea
              rows={2}
              value={promoBanner.subtitle}
              onChange={(e) => setPromoBanner({ ...promoBanner, subtitle: e.target.value })}
              placeholder="Promotional Section Subtitle"
              className={INPUT_CLS}
            />
          </div>
        </div>

        <div className={`${CARD_CLS} p-5 space-y-4`}>
          <h4 className="font-serif text-lg font-semibold">Fallback Editorial Hero Banner</h4>
          <div className="relative aspect-[16/7] rounded-xl overflow-hidden bg-black/5 border border-[#EAE7E1]">
            <img src={heroBanner.imageUrl} alt={heroBanner.title} className="w-full h-full object-cover object-top" />
            <label className="absolute bottom-2 right-2 px-3 py-1.5 rounded bg-white/95 text-[#111111] text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1 shadow">
              <Upload className="w-3 h-3" />
              {uploadingTarget === 'hero-fallback' ? 'Uploading...' : 'Replace Image'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    uploadBannerAsset(
                      'hero-fallback',
                      f,
                      (url) => setHeroBanner((prev) => ({ ...prev, imageUrl: url })),
                      heroBanner.title || 'Hero Fallback Banner',
                    );
                  }
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <input
              type="text"
              value={heroBanner.title}
              onChange={(e) => setHeroBanner({ ...heroBanner, title: e.target.value })}
              placeholder="Banner Title"
              className={`${INPUT_CLS} sm:col-span-2`}
            />
            <input
              type="text"
              value={heroBanner.subtitle}
              onChange={(e) => setHeroBanner({ ...heroBanner, subtitle: e.target.value })}
              placeholder="Banner Subtitle"
              className={`${INPUT_CLS} sm:col-span-2`}
            />
            <input
              type="text"
              value={heroBanner.ctaPrimary}
              onChange={(e) => setHeroBanner({ ...heroBanner, ctaPrimary: e.target.value })}
              placeholder="Primary CTA Label"
              className={INPUT_CLS}
            />
            <input
              type="text"
              value={heroBanner.ctaSecondary}
              onChange={(e) => setHeroBanner({ ...heroBanner, ctaSecondary: e.target.value })}
              placeholder="Secondary CTA Label"
              className={INPUT_CLS}
            />
          </div>
        </div>
      </div>

      {deletingSlideIdx !== null && slides[deletingSlideIdx] && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setDeletingSlideIdx(null)}
        >
          <div className={`${CARD_CLS} max-w-md w-full p-6 space-y-4`} onClick={(e) => e.stopPropagation()}>
            <h3 className="font-serif text-2xl font-semibold">Permanently Delete Hero Banner</h3>
            <p className="text-sm text-[#111111]/80">
              Remove <strong>{slides[deletingSlideIdx].heading || slides[deletingSlideIdx].alt || `Slide 0${deletingSlideIdx + 1}`}</strong>? Click &ldquo;Save &amp; Publish Banners&rdquo; afterwards to commit permanently.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingSlideIdx(null)}
                className="px-4 py-2 rounded-lg border border-[#EAE7E1] text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setSlides(slides.filter((_, i) => i !== deletingSlideIdx));
                  setDeletingSlideIdx(null);
                }}
                className="px-5 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold"
              >
                DELETE BANNER
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
