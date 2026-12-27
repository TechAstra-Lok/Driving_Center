// Centralized API client for the Python REST v1 backend.
// Session Bearer token is held in memory only (never localStorage/sessionStorage).

let memoryToken = null;

export function setAuthToken(token) {
  memoryToken = token || null;
}

export function getAuthToken() {
  return memoryToken;
}

export async function apiRequest(path, options = {}) {
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs || 12000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const headers = {
    'X-Requested-With': 'fetch',
    ...(options.headers || {}),
  };
  if (memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
  }
  let body = options.body;
  if (body !== undefined && !(body instanceof FormData) && typeof body !== 'string') {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }

  try {
    const res = await fetch(path, {
      method: options.method || 'GET',
      headers,
      body,
      credentials: 'same-origin',
      signal: controller.signal,
    });
    const contentType = res.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await res.json() : null;
    if (!res.ok) {
      const msg = payload?.error?.message || `Request failed (${res.status})`;
      const code = payload?.error?.code || 'HTTP_ERROR';
      const err = new Error(msg);
      err.status = res.status;
      err.code = code;
      throw err;
    }
    return payload;
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  get: (p) => apiRequest(p),
  post: (p, body) => apiRequest(p, { method: 'POST', body }),
  put: (p, body) => apiRequest(p, { method: 'PUT', body }),
  patch: (p, body) => apiRequest(p, { method: 'PATCH', body }),
  del: (p) => apiRequest(p, { method: 'DELETE' }),
};
