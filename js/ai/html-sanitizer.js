import { escapeHTML } from '../utils.js';

const ALLOWED_TAGS = new Set([
  'A', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'P', 'BR', 'HR',
  'DIV', 'SPAN', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'CODE', 'PRE',
  'H2', 'H3', 'H4', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD'
]);
const DROP_CONTENT_TAGS = new Set([
  'SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH',
  'TEMPLATE', 'NOSCRIPT', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA',
  'SELECT', 'OPTION', 'VIDEO', 'AUDIO', 'SOURCE'
]);

function safeHref(value) {
  const href = String(value || '').trim();
  if (!href || /[\u0000-\u001f\u007f]/.test(href)) return '';
  if (/^(https?:|mailto:)/i.test(href)) return href;
  if (/^(\/(?!\/)|\.{1,2}\/|#)/.test(href)) return href;
  return '';
}

/**
 * Keep a small formatting allowlist and discard executable elements/attributes.
 * In non-browser runtimes, escape markup instead of attempting regex sanitization.
 */
export function sanitizeHTML(value) {
  const input = String(value ?? '');
  if (!input) return '';
  if (typeof DOMParser === 'undefined' || typeof document === 'undefined') {
    return escapeHTML(input).replace(/\n/g, '<br>');
  }

  try {
    const parsed = new DOMParser().parseFromString(input, 'text/html');
    const output = document.createElement('div');

    const copyNode = (source, target) => {
      for (const child of Array.from(source.childNodes || [])) {
        if (child.nodeType === 3) {
          target.appendChild(document.createTextNode(child.nodeValue || ''));
          continue;
        }
        if (child.nodeType !== 1) continue;

        const tag = child.tagName.toUpperCase();
        if (DROP_CONTENT_TAGS.has(tag)) continue;

        if (!ALLOWED_TAGS.has(tag)) {
          copyNode(child, target);
          continue;
        }

        const clean = document.createElement(tag.toLowerCase());
        if (tag === 'A') {
          const href = safeHref(child.getAttribute('href'));
          if (href) clean.setAttribute('href', href);
          clean.setAttribute('rel', 'noopener noreferrer');
        }
        copyNode(child, clean);
        target.appendChild(clean);
      }
    };

    copyNode(parsed.body, output);
    return output.innerHTML;
  } catch {
    return escapeHTML(input).replace(/\\n/g, '<br>');
  }
}
