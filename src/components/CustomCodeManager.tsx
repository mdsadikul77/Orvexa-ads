import { useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';

function appendTagAttributes(source: Element, target: HTMLElement) {
  for (const attr of Array.from(source.attributes)) {
    target.setAttribute(attr.name, attr.value);
  }
}

export function CustomCodeManager() {
  const { storefront } = useAuth();
  const lastScriptSigRef = useRef<string>('');

  const customCode = storefront?.settings?.customCode;
  const enabled = customCode?.enabled !== false;
  const customCss = enabled ? customCode?.customCss || '' : '';
  const headScripts = enabled ? customCode?.headScripts || '' : '';
  const customJs = enabled ? customCode?.customJs || '' : '';

  // Apply live Custom CSS
  useEffect(() => {
    const styleId = 'orvexa-admin-custom-css';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!customCss.trim()) {
      if (styleEl) styleEl.remove();
      return;
    }
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = customCss;
  }, [customCss]);

  // Apply live Global Ad Network Tags (<meta>, <link>, AdSense, Adsterra, Google Ad Manager, Analytics) & Custom JS
  useEffect(() => {
    const sig = `${enabled ? '1' : '0'}::${headScripts}::${customJs}`;
    if (sig === lastScriptSigRef.current) return;
    lastScriptSigRef.current = sig;

    // Remove previously injected non-AdSense custom scripts and meta/link tags
    document.querySelectorAll('[data-orvexa-custom-head="true"]').forEach((el) => el.remove());
    document.querySelectorAll('[data-orvexa-custom-script="true"]').forEach((el) => {
      const src = el.getAttribute('src') || '';
      if (!enabled || !src.includes('pagead2.googlesyndication.com/pagead/js/adsbygoogle.js')) {
        el.remove();
      }
    });
    if (!enabled) return;

    const injectBlock = (raw: string, target: HTMLElement, allowHeadTags: boolean) => {
      const trimmed = raw.trim();
      if (!trimmed) return;

      if (/<(script|meta|link)[\s>]/i.test(trimmed)) {
        try {
          const doc = new DOMParser().parseFromString(trimmed, 'text/html');

          if (allowHeadTags) {
            const headTags = Array.from(doc.querySelectorAll('meta, link'));
            for (const tag of headTags) {
              const el = document.createElement(tag.tagName.toLowerCase());
              el.setAttribute('data-orvexa-custom-head', 'true');
              appendTagAttributes(tag, el);
              document.head.appendChild(el);
            }
          }

          const scripts = Array.from(doc.querySelectorAll('script'));
          for (const s of scripts) {
            const srcAttr = s.getAttribute('src') || '';
            // Avoid re-injecting identical AdSense global script if already active in <head>
            if (
              srcAttr &&
              srcAttr.includes('pagead2.googlesyndication.com/pagead/js/adsbygoogle.js') &&
              document.head.querySelector(`script[src="${CSS.escape(srcAttr)}"]`)
            ) {
              continue;
            }

            const newScript = document.createElement('script');
            newScript.setAttribute('data-orvexa-custom-script', 'true');
            appendTagAttributes(s, newScript);
            if (s.hasAttribute('async')) newScript.async = true;
            if (s.hasAttribute('defer')) newScript.defer = true;
            if (s.src) {
              newScript.src = s.src;
            } else if (s.textContent) {
              newScript.textContent = `(function(){try{${s.textContent}\n}catch(e){}})();`;
            }
            target.appendChild(newScript);
          }
        } catch {
          // ignore malformed snippet
        }
      } else {
        const newScript = document.createElement('script');
        newScript.setAttribute('data-orvexa-custom-script', 'true');
        newScript.textContent = `(function(){try{${trimmed}\n}catch(e){}})();`;
        target.appendChild(newScript);
      }
    };

    if (headScripts.trim()) injectBlock(headScripts, document.head, true);
    if (customJs.trim()) injectBlock(customJs, document.body, false);
  }, [enabled, headScripts, customJs]);

  return null;
}
