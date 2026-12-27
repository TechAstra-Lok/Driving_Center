// Safe DOM helpers — zero raw HTML interpolation for untrusted content.

export function safeUrl(url, fallback = '') {
  if (!url || typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    return fallback;
  }
  return fallback;
}

export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, val] of Object.entries(attrs || {})) {
    if (val === null || val === undefined || val === false) continue;
    if (key === 'className') {
      node.className = String(val);
    } else if (key === 'text') {
      node.textContent = String(val);
    } else if (key.startsWith('on') && typeof val === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), val);
    } else if (key === 'href' || key === 'src') {
      node.setAttribute(key, safeUrl(String(val), '#'));
    } else if (val === true) {
      node.setAttribute(key, '');
    } else {
      node.setAttribute(key, String(val));
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child === null || child === undefined || child === false) continue;
    if (typeof child === 'string' || typeof child === 'number') {
      node.appendChild(document.createTextNode(String(child)));
    } else {
      node.appendChild(child);
    }
  }
  return node;
}

export function clear(node) {
  while (node && node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

export function safeImage(src, alt, className = '') {
  const clean = safeUrl(src, '');
  if (!clean) {
    return el('div', { className: 'img-fallback', role: 'img', 'aria-label': alt }, [alt || 'Image']);
  }
  const img = el('img', {
    src: clean,
    alt: alt || '',
    loading: 'lazy',
    referrerpolicy: 'no-referrer',
    className,
  });
  img.addEventListener('error', () => {
    const parent = img.parentNode;
    if (parent) {
      parent.replaceChild(
        el('div', { className: 'img-fallback', role: 'img', 'aria-label': alt }, [alt || 'Image']),
        img,
      );
    }
  }, { once: true });
  return img;
}
