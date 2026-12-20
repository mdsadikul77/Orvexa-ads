import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Sparkles } from 'lucide-react';
import { apiUrl } from '../lib/apiConfig';
import type { Advertisement } from '../types';
import { SafeImage } from './SafeImage';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

interface AdSlotProps {
  placement: Advertisement['placement'];
  advertisements: Advertisement[];
  className?: string;
}

function isSafeTargetUrl(url: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return trimmed;
    return null;
  } catch {
    return null;
  }
}

export function isGoogleAdSenseCode(htmlCode?: string | null, jsCode?: string | null): boolean {
  const combined = `${htmlCode || ''}\n${jsCode || ''}`;
  return /pagead2\.googlesyndication\.com|adsbygoogle|google-adsense-account|data-ad-client/i.test(combined);
}

function extractAdSenseAssets(htmlCode?: string | null, jsCode?: string | null) {
  const combined = `${htmlCode || ''}\n${jsCode || ''}`.trim();
  const doc = new DOMParser().parseFromString(combined, 'text/html');

  const scriptEls = Array.from(doc.querySelectorAll('script'));
  let scriptSrc: string | null = null;
  for (const s of scriptEls) {
    const src = s.getAttribute('src') || '';
    if (src.includes('googlesyndication.com/pagead/js/adsbygoogle.js')) {
      scriptSrc = src;
      break;
    }
  }

  const insElements = Array.from(doc.querySelectorAll('ins.adsbygoogle, ins[data-ad-client]'));
  const insConfigs = insElements.map((ins) => {
    const attrs: Array<[string, string]> = [];
    for (const attr of Array.from(ins.attributes)) {
      const name = attr.name.toLowerCase();
      if (name === 'class' || name === 'style' || name.startsWith('data-')) {
        attrs.push([attr.name, attr.value]);
      }
    }
    return {
      attrs,
      adClient: ins.getAttribute('data-ad-client') || '',
      adSlot: ins.getAttribute('data-ad-slot') || '',
    };
  });

  if (!scriptSrc) {
    const firstClient = insConfigs.find((c) => c.adClient)?.adClient;
    if (firstClient) {
      scriptSrc = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(firstClient)}`;
    }
  }

  return { scriptSrc, insConfigs };
}

function ensureAdSenseScriptLoaded(scriptSrc: string | null): Promise<void> {
  if (!scriptSrc) return Promise.resolve();
  const existing = Array.from(document.querySelectorAll('script')).find(
    (s) => (s.getAttribute('src') || '').includes('pagead2.googlesyndication.com/pagead/js/adsbygoogle.js')
  );
  if (existing) return Promise.resolve();

  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.src = scriptSrc;
    s.setAttribute('data-orvexa-adsense-script', 'true');
    s.onload = () => resolve();
    s.onerror = () => resolve();
    document.head.appendChild(s);
  });
}

function GoogleAdSenseUnit({ ad }: { ad: Advertisement }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [adStatus, setAdStatus] = useState<'loading' | 'ready' | 'empty'>('loading');

  const parsed = useMemo(() => extractAdSenseAssets(ad.htmlCode, ad.jsCode), [ad.htmlCode, ad.jsCode]);
  const href = isSafeTargetUrl(ad.targetUrl);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    container.innerHTML = '';
    if (parsed.insConfigs.length === 0) {
      setAdStatus('empty');
      return;
    }

    let cancelled = false;
    setAdStatus('loading');

    const createdIns: HTMLElement[] = [];
    for (const cfg of parsed.insConfigs) {
      const ins = document.createElement('ins');
      ins.className = 'adsbygoogle';
      for (const [k, v] of cfg.attrs) {
        if (k.toLowerCase() === 'class') {
          ins.className = v.includes('adsbygoogle') ? v : `adsbygoogle ${v}`;
        } else {
          ins.setAttribute(k, v);
        }
      }
      // Guarantee full responsive width so AdSense never fails with availableWidth=0
      if (!ins.style.display) ins.style.display = 'block';
      if (!ins.style.width) ins.style.width = '100%';
      container.appendChild(ins);
      createdIns.push(ins);
    }

    let retryTimer: number | null = null;
    const pushAds = async () => {
      await ensureAdSenseScriptLoaded(parsed.scriptSrc);
      if (cancelled) return;

      const tryPush = () => {
        if (cancelled || !hostRef.current) return false;
        if (hostRef.current.offsetWidth < 50) return false;
        window.adsbygoogle = window.adsbygoogle || [];
        for (const ins of createdIns) {
          if (!ins.getAttribute('data-adsbygoogle-status') && !ins.getAttribute('data-orvexa-pushed')) {
            ins.setAttribute('data-orvexa-pushed', 'true');
            try {
              window.adsbygoogle.push({});
            } catch {
              // Ignore duplicate or blocked AdSense push
            }
          }
        }
        setAdStatus('ready');
        return true;
      };

      requestAnimationFrame(() => {
        if (!tryPush() && !cancelled) {
          retryTimer = window.setTimeout(tryPush, 250);
        }
      });
    };

    pushAds();

    return () => {
      cancelled = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
    };
  }, [parsed]);

  return (
    <div className="rounded-2xl glass-card overflow-hidden" aria-label={ad.title}>
      <div className="px-3.5 py-1.5 border-b border-white/10 flex items-center justify-between text-[11px] text-slate-400">
        <span>স্পন্সরড বিজ্ঞাপন · {ad.title}</span>
        {href && (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="inline-flex items-center gap-1 text-[#C8FA50] hover:underline font-semibold"
          >
            ভিজিট করুন <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
      <div className="w-full min-h-[100px] p-2 sm:p-3 box-border">
        <div ref={hostRef} className="w-full min-w-[250px] block" />
        {adStatus === 'empty' && (
          <div className="text-center text-xs text-slate-400 py-6">
            AdSense ইউনিট কনফিগার করা হয়েছে (সঠিক &lt;ins class="adsbygoogle"&gt; ট্যাগ পেস্ট করুন)।
          </div>
        )}
      </div>
    </div>
  );
}

function detectAdMinHeight(htmlCode?: string | null, jsCode?: string | null): { initial: number; min: number } {
  const combined = `${htmlCode || ''}\n${jsCode || ''}`;
  if (/['"]height['"]\s*:\s*50\b|height\s*:\s*50\b/i.test(combined)) {
    return { initial: 66, min: 58 };
  }
  if (/['"]height['"]\s*:\s*90\b|height\s*:\s*90\b/i.test(combined)) {
    return { initial: 106, min: 96 };
  }
  if (/['"]height['"]\s*:\s*250\b|height\s*:\s*250\b/i.test(combined)) {
    return { initial: 266, min: 250 };
  }
  return { initial: 120, min: 80 };
}

function formatAdCodeForIframe(htmlCode?: string | null, jsCode?: string | null, minHeight = 80): string {
  const rawHtml = (htmlCode || '').trim();
  const rawJs = (jsCode || '').trim();

  // If Admin pasted full <script src="..."> or <script>...</script> tags inside jsCode (standard for Adsterra / GAM),
  // keep those tags intact instead of double-wrapping them in another <script> tag.
  let jsBlock = '';
  if (rawJs) {
    if (/<script[\s>]/i.test(rawJs)) {
      jsBlock = rawJs;
    } else {
      jsBlock = `<script>${rawJs.replace(/<\/script/gi, '<\\/script')}</script>`;
    }
  }

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <base target="_blank" />
    <style>
      html, body {
        margin: 0;
        padding: 0;
        width: 100%;
        background: transparent;
        color: #f8fafc;
        font-family: system-ui, -apple-system, sans-serif;
        overflow-x: hidden;
      }
      #orvexa-ad-root {
        min-height: ${minHeight}px;
        width: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
        padding: 4px;
        box-sizing: border-box;
      }
      #orvexa-ad-root > * {
        margin-left: auto;
        margin-right: auto;
      }
      img, iframe, ins { max-width: 100%; border-radius: 8px; }
    </style>
  </head>
  <body>
    <div id="orvexa-ad-root">
      ${rawHtml}
      ${jsBlock}
    </div>
    <script>
      (function() {
        function reportHeight() {
          try {
            var root = document.getElementById('orvexa-ad-root');
            var h = Math.max(${minHeight}, Math.min(680, (root ? root.scrollHeight : document.body.scrollHeight) + 6));
            window.parent.postMessage({ type: 'orvexa-ad-resize', height: h }, '*');
          } catch (e) {}
        }
        window.addEventListener('load', reportHeight);
        setTimeout(reportHeight, 400);
        setTimeout(reportHeight, 1500);
        if (typeof ResizeObserver !== 'undefined') {
          try {
            new ResizeObserver(reportHeight).observe(document.body);
          } catch (e) {}
        }
      })();
    </script>
  </body>
</html>`;
}

export function isAdsterraUnitCode(htmlCode?: string | null, jsCode?: string | null): boolean {
  const combined = `${htmlCode || ''}\n${jsCode || ''}`;
  return /atOptions|container-[a-f0-9]{16,}|bicea\.org|afders\.org|arwf\.org|effectivegatecpm\.com|highperformanceformat\.com|profitablecpmrate\.com|data-cfasync/i.test(
    combined
  );
}

function SandboxedAdFrame({ ad }: { ad: Advertisement }) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const sizeHint = useMemo(() => detectAdMinHeight(ad.htmlCode, ad.jsCode), [ad.htmlCode, ad.jsCode]);
  const [frameHeight, setFrameHeight] = useState(sizeHint.initial);
  const useSameOriginAdFrame = useMemo(
    () => Boolean(ad.id) && isAdsterraUnitCode(ad.htmlCode, ad.jsCode),
    [ad.id, ad.htmlCode, ad.jsCode]
  );

  useEffect(() => {
    setFrameHeight(sizeHint.initial);
  }, [sizeHint.initial]);

  const srcDoc = useMemo(
    () => (useSameOriginAdFrame ? undefined : formatAdCodeForIframe(ad.htmlCode, ad.jsCode, sizeHint.min)),
    [useSameOriginAdFrame, ad.htmlCode, ad.jsCode, sizeHint.min]
  );
  const frameSrc = useMemo(
    () => (useSameOriginAdFrame ? apiUrl(`/api/ad-frame/${encodeURIComponent(ad.id)}`) : undefined),
    [useSameOriginAdFrame, ad.id]
  );
  const href = isSafeTargetUrl(ad.targetUrl);

  useEffect(() => {
    const onMessage = (evt: MessageEvent) => {
      if (!iframeRef.current || evt.source !== iframeRef.current.contentWindow) return;
      if (evt.data && evt.data.type === 'orvexa-ad-resize' && typeof evt.data.height === 'number') {
        const clamped = Math.max(sizeHint.min, Math.min(680, Math.round(evt.data.height)));
        setFrameHeight(clamped);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [sizeHint.min]);

  return (
    <div className="rounded-2xl glass-card overflow-hidden" aria-label={ad.title}>
      <div className="px-3.5 py-1.5 border-b border-white/10 flex items-center justify-between text-[11px] text-slate-400">
        <span>স্পন্সরড বিজ্ঞাপন · {ad.title}</span>
        {href && (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="inline-flex items-center gap-1 text-[#C8FA50] hover:underline font-semibold"
          >
            ভিজিট করুন <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
      {/*
        Adsterra units load via /api/ad-frame/:id so they receive a real HTTPS origin & Referer
        (preventing null-origin SecurityError / no-fill) while keeping atOptions & container IDs isolated.
        All other third-party HTML/JS stays inside a strict opaque sandbox (no allow-same-origin).
      */}
      <iframe
        ref={iframeRef}
        title={ad.title}
        src={frameSrc}
        srcDoc={srcDoc}
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox={
          useSameOriginAdFrame
            ? 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms allow-top-navigation-by-user-activation'
            : 'allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms allow-top-navigation-by-user-activation'
        }
        style={{ height: `${frameHeight}px` }}
        className="w-full border-0 bg-transparent transition-[height] duration-200"
      />
    </div>
  );
}

export function AdSlot({ placement, advertisements, className = '' }: AdSlotProps) {
  const activeAds = useMemo(
    () => advertisements.filter((a) => a.placement === placement && Boolean(a.isActive)),
    [advertisements, placement]
  );

  if (activeAds.length === 0) return null;

  return (
    <div className={`space-y-4 ${className}`}>
      {activeAds.map((ad) => (
        <AdUnitRenderer key={ad.id} ad={ad} />
      ))}
    </div>
  );
}

export function AdUnitRenderer({ ad }: { ad: Advertisement }) {
  const href = isSafeTargetUrl(ad.targetUrl);

  if (ad.placement === 'global_script') {
    return (
      <div className="rounded-2xl bg-[#0B0E17] border border-amber-400/30 p-4 text-xs text-amber-200 space-y-1">
        <div className="font-bold">গ্লোবাল স্ক্রিপ্ট বিজ্ঞাপন ({ad.title})</div>
        <p className="text-slate-300 leading-relaxed">
          এটি সাইট-ওয়াইড ফ্লোটিং/পপআপ স্ক্রিপ্ট (Social Bar / Popunder)। নিরাপদ রাখতে অ্যাডমিন প্যানেল বা চেকআউট পেজে এটি লোড হয় না। উপরের <strong>সক্রিয় / নিষ্ক্রিয়</strong> বাটন দিয়ে এটি সরাসরি ওয়েবসাইটে চালু বা বন্ধ করুন।
        </p>
      </div>
    );
  }

  if (ad.adType === 'html' || ad.adType === 'js') {
    if (isGoogleAdSenseCode(ad.htmlCode, ad.jsCode)) {
      return <GoogleAdSenseUnit ad={ad} />;
    }
    return <SandboxedAdFrame ad={ad} />;
  }

  const hasImage = Boolean(ad.imageUrl && ad.imageUrl.trim());

  // Direct Link / Smartlink CTA Card (e.g. Adsterra Direct Link without banner image)
  if (!hasImage && href) {
    return (
      <a
        href={href}
        target={href.startsWith('http') ? '_blank' : undefined}
        rel={href.startsWith('http') ? 'noopener noreferrer sponsored' : undefined}
        className="group block rounded-2xl glass-card border border-purple-500/30 hover:border-[#C8FA50]/50 p-4 sm:p-5 transition-all"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-400/35 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-[#C8FA50]" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-purple-300">
                স্পন্সরড পার্টনার অফার
              </div>
              <div className="text-sm sm:text-base font-bold text-white truncate group-hover:text-[#C8FA50] transition-colors">
                {ad.title}
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full glow-lime-btn text-xs font-extrabold shrink-0">
            অফার দেখুন <ExternalLink className="w-3.5 h-3.5" />
          </span>
        </div>
      </a>
    );
  }

  const content = (
    <div className="group relative rounded-2xl overflow-hidden glass-card hover:border-purple-400/40 transition-colors">
      <div className="aspect-[16/5] sm:aspect-[21/6] max-h-56 w-full overflow-hidden bg-[#0B0D14]">
        <SafeImage
          src={ad.imageUrl}
          alt={ad.title}
          fallbackLabel={ad.title}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
      </div>
      <div className="px-4 py-2.5 flex items-center justify-between bg-[#0E111B]/90 border-t border-white/10">
        <span className="text-xs text-slate-400">স্পন্সরড · {ad.title}</span>
        {href && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C8FA50]">
            ভিজিট করুন <ExternalLink className="w-3.5 h-3.5" />
          </span>
        )}
      </div>
    </div>
  );

  return href ? (
    <a
      href={href}
      target={href.startsWith('http') ? '_blank' : undefined}
      rel={href.startsWith('http') ? 'noopener noreferrer sponsored' : undefined}
      className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8FA50] rounded-2xl"
    >
      {content}
    </a>
  ) : (
    <div>{content}</div>
  );
}

const PUBLIC_GLOBAL_AD_VIEWS = new Set(['home', 'categories', 'product', 'seller-profile', 'page']);

/**
 * Loads active `global_script` ads (e.g., Adsterra Social Bar or Popunder) ONLY on public storefront pages.
 * Toggling an ad OFF in Admin Panel → Ad Management immediately removes its script from the page.
 */
export function GlobalAdScriptsManager({
  advertisements,
  activeView,
}: {
  advertisements: Advertisement[];
  activeView: string;
}) {
  const activeGlobalAds = useMemo(() => {
    if (!PUBLIC_GLOBAL_AD_VIEWS.has(activeView)) return [];
    return advertisements.filter(
      (a) => a.placement === 'global_script' && Boolean(a.isActive) && Boolean((a.jsCode || a.htmlCode || '').trim())
    );
  }, [advertisements, activeView]);

  const signature = useMemo(
    () => activeGlobalAds.map((a) => `${a.id}:${a.htmlCode || ''}:${a.jsCode || ''}`).join('||'),
    [activeGlobalAds]
  );

  useEffect(() => {
    document.querySelectorAll('[data-orvexa-global-ad]').forEach((el) => el.remove());
    if (activeGlobalAds.length === 0) return;

    const parser = new DOMParser();
    for (const ad of activeGlobalAds) {
      const combined = `${ad.htmlCode || ''}\n${ad.jsCode || ''}`.trim();
      if (!combined) continue;

      if (/<script[\s>]/i.test(combined)) {
        const doc = parser.parseFromString(combined, 'text/html');
        doc.querySelectorAll('script').forEach((orig) => {
          const s = document.createElement('script');
          Array.from(orig.attributes).forEach((attr) => s.setAttribute(attr.name, attr.value));
          s.setAttribute('data-orvexa-global-ad', ad.id);
          if (orig.textContent) s.textContent = orig.textContent;
          document.body.appendChild(s);
        });
      } else {
        const s = document.createElement('script');
        s.setAttribute('data-orvexa-global-ad', ad.id);
        s.textContent = combined;
        document.body.appendChild(s);
      }
    }

    return () => {
      document.querySelectorAll('[data-orvexa-global-ad]').forEach((el) => el.remove());
    };
  }, [signature]);

  return null;
}
