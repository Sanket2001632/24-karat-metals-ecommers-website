(() => {
  const presets = {
    heritage: {
      label: 'Heritage Temple Green',
      family: 'Forest & Gold',
      primary_color: '#173d35',
      secondary_color: '#214d43',
      accent_color: '#bd8b43',
      accent_soft: '#f3d67b',
      page_bg: '#ffffff',
      surface_bg: '#f8f6f0',
      text_color: '#202820',
      muted_color: '#697169',
      heading_color: '#263a30',
      header_bg: '#13332c',
      header_text: '#f8f5ec',
      nav_bg: '#f7f8f7',
      nav_text: '#26352d',
      banner_bg: '#f3f5f1',
      banner_art_bg: '#ebe4d2',
      banner_text: '#263a30',
      story_bg: '#173d35',
      story_text: '#ffffff',
      footer_bg: '#f5f3ec',
      footer_text: '#202820',
      display_font: 'Playfair Display',
      body_font: 'DM Sans',
      body_size: '14px',
      heading_weight: '600',
    },
    'temple-gold': {
      label: 'Sacred Brass & Sandalwood',
      family: 'Bronze & Sandalwood',
      primary_color: '#5a3418',
      secondary_color: '#734522',
      accent_color: '#c6923a',
      accent_soft: '#f2d992',
      page_bg: '#fdfaf3',
      surface_bg: '#f8f1e2',
      text_color: '#2d2016',
      muted_color: '#756250',
      heading_color: '#472812',
      header_bg: '#3b2210',
      header_text: '#fdf6e7',
      nav_bg: '#f3ead6',
      nav_text: '#472812',
      banner_bg: '#f4ead4',
      banner_art_bg: '#e8d5b0',
      banner_text: '#3b2210',
      story_bg: '#3b2210',
      story_text: '#fdf6e7',
      footer_bg: '#2b180b',
      footer_text: '#f5ead3',
      display_font: 'Cinzel',
      body_font: 'Plus Jakarta Sans',
      body_size: '14px',
      heading_weight: '600',
    },
    'sindoor-crimson': {
      label: 'Royal Maroon & Temple Gold',
      family: 'Sindoor & Gold',
      primary_color: '#6b1d28',
      secondary_color: '#882836',
      accent_color: '#d4a24c',
      accent_soft: '#f4dc9c',
      page_bg: '#fffaf7',
      surface_bg: '#faf0eb',
      text_color: '#2e1d20',
      muted_color: '#7a5d62',
      heading_color: '#5a1620',
      header_bg: '#581620',
      header_text: '#fff6ee',
      nav_bg: '#f7ebe5',
      nav_text: '#581620',
      banner_bg: '#f6e8e1',
      banner_art_bg: '#ebd2c5',
      banner_text: '#4c131b',
      story_bg: '#581620',
      story_text: '#fff6ee',
      footer_bg: '#421017',
      footer_text: '#f9ebe4',
      display_font: 'Cormorant Garamond',
      body_font: 'DM Sans',
      body_size: '14px',
      heading_weight: '600',
    },
    'peacock-bronze': {
      label: 'Peacock Teal & Aged Copper',
      family: 'Peacock & Copper',
      primary_color: '#11464d',
      secondary_color: '#1a5c65',
      accent_color: '#b86b35',
      accent_soft: '#efd2a8',
      page_bg: '#fafcfd',
      surface_bg: '#eef5f5',
      text_color: '#1b2b2e',
      muted_color: '#5d7174',
      heading_color: '#0e3a40',
      header_bg: '#0f3c42',
      header_text: '#f4fbfb',
      nav_bg: '#e8f1f2',
      nav_text: '#11464d',
      banner_bg: '#e9f2f2',
      banner_art_bg: '#d4e5e5',
      banner_text: '#0e3a40',
      story_bg: '#0f3c42',
      story_text: '#f4fbfb',
      footer_bg: '#0b2d32',
      footer_text: '#e6f2f2',
      display_font: 'Playfair Display',
      body_font: 'Inter',
      body_size: '14px',
      heading_weight: '600',
    },
    indigo: {
      label: 'Royal Indigo & Brass',
      family: 'Indigo & Brass',
      primary_color: '#263654',
      secondary_color: '#344b70',
      accent_color: '#bd9554',
      accent_soft: '#ead8b4',
      page_bg: '#fcfcfe',
      surface_bg: '#f2f4f8',
      text_color: '#1f2735',
      muted_color: '#636d7f',
      heading_color: '#1e2c45',
      header_bg: '#1c283e',
      header_text: '#f6f8fc',
      nav_bg: '#eef1f6',
      nav_text: '#22314d',
      banner_bg: '#edf0f6',
      banner_art_bg: '#dce2ee',
      banner_text: '#1e2c45',
      story_bg: '#1c283e',
      story_text: '#f6f8fc',
      footer_bg: '#151e30',
      footer_text: '#e8ecf4',
      display_font: 'Lora',
      body_font: 'Plus Jakarta Sans',
      body_size: '14px',
      heading_weight: '600',
    },
    terracotta: {
      label: 'Earthen Terracotta & Ochre',
      family: 'Terracotta & Ochre',
      primary_color: '#713f32',
      secondary_color: '#8a5140',
      accent_color: '#bc8750',
      accent_soft: '#ead0ae',
      page_bg: '#fffdf9',
      surface_bg: '#f8f0e7',
      text_color: '#30241d',
      muted_color: '#7a6558',
      heading_color: '#5a3025',
      header_bg: '#593025',
      header_text: '#fdf6ee',
      nav_bg: '#f4e8dc',
      nav_text: '#5a3025',
      banner_bg: '#f4e7da',
      banner_art_bg: '#e6d0bc',
      banner_text: '#4f291f',
      story_bg: '#593025',
      story_text: '#fdf6ee',
      footer_bg: '#422219',
      footer_text: '#f6eadd',
      display_font: 'Cormorant Garamond',
      body_font: 'Manrope',
      body_size: '14px',
      heading_weight: '600',
    },
  };

  const fontPairings = {
    display: [
      { value: 'Playfair Display', label: 'Playfair Display (Classic Editorial Serif)' },
      { value: 'Cormorant Garamond', label: 'Cormorant Garamond (Luxury Heritage Serif)' },
      { value: 'Cinzel', label: 'Cinzel (Temple & Royal Inscription)' },
      { value: 'Lora', label: 'Lora (Warm Literary Serif)' },
      { value: 'DM Sans', label: 'DM Sans (Clean Modern Sans)' },
    ],
    body: [
      { value: 'DM Sans', label: 'DM Sans (Crisp Storefront)' },
      { value: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans (Refined Geometric)' },
      { value: 'Inter', label: 'Inter (Clean Catalogue)' },
      { value: 'Manrope', label: 'Manrope (Warm Modernist)' },
      { value: 'Lora', label: 'Lora (Editorial Serif)' },
    ],
  };

  const DEFAULT_LOGO_PATH = '/assets/aistudio/24_Karat_metals__1__c142ce5d.png';
  const DEFAULT_LOGO_ALT = '24 Karat Metals';

  const defaultImageRatios = {
    product_image_ratio: '1 / 1',
    product_image_fit: 'cover',
    hero_image_ratio: '4 / 3',
    banner_image_ratio: '16 / 9',
    category_image_ratio: '16 / 10',
    logo_path: DEFAULT_LOGO_PATH,
    logo_alt: DEFAULT_LOGO_ALT,
    logo_image_ratio: '3 / 1',
    logo_image_fit: 'contain',
  };

  const imageRatioCatalog = {
    product: [
      { value: '1 / 1', label: '1:1 · Square', hint: '1000 × 1000 px', maxDim: 1200 },
      { value: '4 / 5', label: '4:5 · Portrait', hint: '1000 × 1250 px', maxDim: 1250 },
      { value: '3 / 4', label: '3:4 · Tall Idol', hint: '900 × 1200 px', maxDim: 1200 },
      { value: '4 / 3', label: '4:3 · Classic', hint: '1200 × 900 px', maxDim: 1200 },
      { value: '3 / 2', label: '3:2 · Wide', hint: '1200 × 800 px', maxDim: 1200 },
    ],
    hero: [
      { value: '4 / 3', label: '4:3 · Editorial (Default)', hint: '1200 × 900 px', maxDim: 1600 },
      { value: '16 / 10', label: '16:10 · Balanced', hint: '1440 × 900 px', maxDim: 1600 },
      { value: '16 / 9', label: '16:9 · Widescreen', hint: '1600 × 900 px', maxDim: 1600 },
      { value: '1 / 1', label: '1:1 · Square', hint: '1080 × 1080 px', maxDim: 1400 },
      { value: '4 / 5', label: '4:5 · Portrait', hint: '1000 × 1250 px', maxDim: 1400 },
    ],
    banner: [
      { value: '16 / 9', label: '16:9 · Widescreen (Default)', hint: '1600 × 900 px', maxDim: 1800 },
      { value: '21 / 9', label: '21:9 · Cinema Wide', hint: '1680 × 720 px', maxDim: 1800 },
      { value: '16 / 10', label: '16:10 · Balanced', hint: '1440 × 900 px', maxDim: 1600 },
      { value: '4 / 3', label: '4:3 · Classic', hint: '1200 × 900 px', maxDim: 1500 },
      { value: '3 / 2', label: '3:2 · Landscape', hint: '1500 × 1000 px', maxDim: 1600 },
    ],
    category: [
      { value: '16 / 10', label: '16:10 · Landscape (Default)', hint: '1280 × 800 px', maxDim: 1280 },
      { value: '4 / 3', label: '4:3 · Classic', hint: '1200 × 900 px', maxDim: 1200 },
      { value: '1 / 1', label: '1:1 · Square', hint: '1000 × 1000 px', maxDim: 1200 },
      { value: '4 / 5', label: '4:5 · Portrait', hint: '1000 × 1250 px', maxDim: 1250 },
    ],
    logo: [
      { value: '3 / 1', label: '3:1 · Horizontal Lockup (Default)', hint: '1500 × 500 px', maxDim: 1800 },
      { value: '4 / 1', label: '4:1 · Ultra-Wide Wordmark', hint: '1600 × 400 px', maxDim: 1800 },
      { value: '5 / 2', label: '5:2 · Wide Crest', hint: '1500 × 600 px', maxDim: 1600 },
      { value: '2 / 1', label: '2:1 · Compact Horizontal', hint: '1200 × 600 px', maxDim: 1400 },
      { value: '16 / 9', label: '16:9 · Landscape Emblem', hint: '1280 × 720 px', maxDim: 1400 },
      { value: '4 / 3', label: '4:3 · Classic Badge', hint: '1000 × 750 px', maxDim: 1200 },
      { value: '1 / 1', label: '1:1 · Square Monogram', hint: '800 × 800 px', maxDim: 1000 },
    ],
  };

  function isValidHex(hex) {
    return typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex.trim());
  }

  function hexLuminance(hex) {
    const clean = hex.trim().slice(1);
    const toLin = (c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    const r = toLin(parseInt(clean.slice(0, 2), 16));
    const g = toLin(parseInt(clean.slice(2, 4), 16));
    const b = toLin(parseInt(clean.slice(4, 6), 16));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function isDarkHex(hex) {
    return isValidHex(hex) && hexLuminance(hex) <= 0.18;
  }

  function clampToDarkHex(hex, fallback = '#13332c') {
    if (!isValidHex(hex)) return fallback;
    const clean = hex.trim().toLowerCase();
    if (hexLuminance(clean) <= 0.16) return clean;
    const r0 = parseInt(clean.slice(1, 3), 16);
    const g0 = parseInt(clean.slice(3, 5), 16);
    const b0 = parseInt(clean.slice(5, 7), 16);
    const toHex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    let lo = 0;
    let hi = 1;
    let best = '#131921';
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2;
      const cand = `#${toHex(r0 * mid)}${toHex(g0 * mid)}${toHex(b0 * mid)}`;
      if (hexLuminance(cand) <= 0.14) {
        best = cand;
        lo = mid;
      } else {
        hi = mid;
      }
    }
    return best;
  }

  function resolveConfig(input) {
    let base;
    if (!input) base = { ...presets.heritage, ...defaultImageRatios };
    else if (typeof input === 'string') base = { ...(presets[input] || presets.heritage), ...defaultImageRatios };
    else base = { ...presets.heritage, ...defaultImageRatios, ...input };
    if (!isDarkHex(base.header_bg)) base.header_bg = '#13332c';
    if (!isValidHex(base.header_text) || isDarkHex(base.header_text)) base.header_text = '#f8f5ec';
    return base;
  }

  function resolveSafeLogoSrc(cfg, versionHint) {
    const raw = typeof cfg?.logo_path === 'string' ? cfg.logo_path.trim() : '';
    const isSafe =
      raw === DEFAULT_LOGO_PATH ||
      /^\/uploads\/branding\/[a-zA-Z0-9._-]+$/.test(raw) ||
      (/^\/assets\/[a-zA-Z0-9._/-]+$/.test(raw) && !raw.includes('..'));
    const base = isSafe ? raw : DEFAULT_LOGO_PATH;
    if (versionHint && base.startsWith('/uploads/')) {
      return `${base}?v=${encodeURIComponent(String(versionHint))}`;
    }
    return base;
  }

  function syncLogoImages(els, src, alt) {
    for (const img of els) {
      if (!img) continue;
      if (img.getAttribute('src') !== src) img.setAttribute('src', src);
      if (alt && img.getAttribute('alt') !== alt) img.setAttribute('alt', alt);
    }
  }

  function fontStack(name, fallback) {
    const clean = String(name || '').replace(/["';]/g, '').trim() || fallback;
    return `"${clean}", ${fallback}`;
  }

  function applyThemeVars(cfg, targetEl) {
    const el = targetEl || document.documentElement;
    if (!el) return false;
    const c = resolveConfig(cfg);
    const vars = {
      '--forest': c.primary_color,
      '--forest2': c.secondary_color,
      '--gold': c.accent_color,
      '--gold-light': c.accent_soft,
      '--cream': c.surface_bg,
      '--paper': c.page_bg,
      '--ink': c.text_color,
      '--muted': c.muted_color,
      '--primary-color': c.primary_color,
      '--secondary-color': c.secondary_color,
      '--accent-color': c.accent_color,
      '--accent-soft': c.accent_soft,
      '--page-bg': c.page_bg,
      '--surface-bg': c.surface_bg,
      '--text-color': c.text_color,
      '--muted-color': c.muted_color,
      '--heading-color': c.heading_color,
      '--header-bg': c.header_bg,
      '--header-text': c.header_text,
      '--nav-bg': c.nav_bg,
      '--nav-text': c.nav_text,
      '--banner-bg': c.banner_bg,
      '--banner-art-bg': c.banner_art_bg,
      '--banner-text': c.banner_text,
      '--story-bg': c.story_bg,
      '--story-text': c.story_text,
      '--footer-bg': c.footer_bg,
      '--footer-text': c.footer_text,
      '--font-display': fontStack(c.display_font, 'Georgia, serif'),
      '--font-body': fontStack(c.body_font, 'system-ui, sans-serif'),
      '--body-size': c.body_size || '14px',
      '--heading-weight': c.heading_weight || '600',
      '--product-card-ratio': c.product_image_ratio || '1 / 1',
      '--product-image-fit': c.product_image_fit || 'cover',
      '--hero-image-ratio': c.hero_image_ratio || '4 / 3',
      '--banner-image-ratio': c.banner_image_ratio || '16 / 9',
      '--category-image-ratio': c.category_image_ratio || '16 / 10',
      '--logo-image-ratio': c.logo_image_ratio || '3 / 1',
      '--logo-image-fit': c.logo_image_fit === 'cover' ? 'cover' : 'contain',
    };
    for (const [k, v] of Object.entries(vars)) {
      if (v) el.style.setProperty(k, String(v));
    }
    el.setAttribute('data-product-fit', c.product_image_fit === 'contain' ? 'contain' : 'cover');
    el.setAttribute('data-logo-fit', c.logo_image_fit === 'cover' ? 'cover' : 'contain');
    const logoSrc = resolveSafeLogoSrc(c, window.storeSettingsData?.updated_at);
    const logoAlt = String(c.logo_alt || DEFAULT_LOGO_ALT).trim() || DEFAULT_LOGO_ALT;
    if (!targetEl || targetEl === document.documentElement) {
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme && c.primary_color) metaTheme.setAttribute('content', c.primary_color);
      syncLogoImages(document.querySelectorAll('.brand-logo-img'), logoSrc, logoAlt);
    } else {
      syncLogoImages(targetEl.querySelectorAll('.tp-brand-logo, .brand-logo-img'), logoSrc, logoAlt);
    }
    return true;
  }

  window.storeThemePresets = presets;
  window.storeFontPairings = fontPairings;
  window.storeImageRatios = imageRatioCatalog;
  window.storeDefaultLogoPath = DEFAULT_LOGO_PATH;
  window.resolveStoreLogoSrc = resolveSafeLogoSrc;
  window.isDarkThemeHex = isDarkHex;
  window.darkenToHeaderHex = clampToDarkHex;
  window.storeSettingsData = null;
  window.applyStoreThemeToElement = (targetEl, presetOrConfig) => applyThemeVars(presetOrConfig, targetEl);
  window.applyStoreTheme = (presetOrConfig) => {
    const isAdminPage = location.pathname.endsWith('/admin.html');
    if (isAdminPage) {
      const cfg = resolveConfig(presetOrConfig);
      const logoSrc = resolveSafeLogoSrc(cfg, window.storeSettingsData?.updated_at);
      const logoAlt = String(cfg.logo_alt || DEFAULT_LOGO_ALT).trim() || DEFAULT_LOGO_ALT;
      syncLogoImages([document.getElementById('adminHeaderBrandLogo')], logoSrc, logoAlt);
      const previewEl = document.getElementById('themeStudioPreview');
      if (previewEl) return applyThemeVars(presetOrConfig, previewEl);
      return true;
    }
    return applyThemeVars(presetOrConfig, document.documentElement);
  };
  window.storeWhatsappNumber = '';

  let settingsFetchPromise = null;
  window.refreshStoreThemeSettings = () => {
    if (settingsFetchPromise) return settingsFetchPromise;
    settingsFetchPromise = fetch('/api/store-settings', { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then((r) => r.json())
      .then((r) => {
        if (r.success && r.data) {
          window.storeSettingsData = r.data;
          window.applyStoreTheme(r.data.theme_config || r.data.theme_preset);
          window.storeWhatsappNumber = String(r.data.whatsapp_number || '').replace(/[^\d]/g, '');
          window.dispatchEvent(new CustomEvent('24km-settings', { detail: r.data }));
          return r.data;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        settingsFetchPromise = null;
      });
    return settingsFetchPromise;
  };

  window.refreshStoreThemeSettings();

  if (!location.pathname.endsWith('/admin.html')) {
    try {
      if (typeof BroadcastChannel === 'function') {
        const ch = new BroadcastChannel('24km-storefront-sync');
        ch.addEventListener('message', (e) => {
          const scopes = e?.data?.scopes;
          if (!Array.isArray(scopes) || scopes.includes('all') || scopes.includes('settings') || scopes.includes('categories')) {
            window.refreshStoreThemeSettings();
          }
        });
      }
    } catch {}
    window.addEventListener('storage', (e) => {
      if (e.key === '24km-store-sync-ts' && e.newValue) {
        window.refreshStoreThemeSettings();
      }
    });
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) window.refreshStoreThemeSettings();
    });
  }
})();
