import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080';

export const api = axios.create({
  baseURL: API_URL,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('nt_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response && err.response.status === 401) {
      // If token is bad/expired, clear it (but don't hard-redirect during login attempts)
      const url = err.config?.url || '';
      if (!url.includes('/auth/login') && !url.includes('/auth/register')) {
        localStorage.removeItem('nt_token');
        localStorage.removeItem('nt_user');
        // gentle redirect only if on a protected page
        if (window.location.pathname.startsWith('/candidate') || window.location.pathname.startsWith('/admin')) {
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(err);
  }
);

export function getStoredUser() {
  try {
    const raw = localStorage.getItem('nt_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function storeAuth(authResponse) {
  localStorage.setItem('nt_token', authResponse.token);
  localStorage.setItem('nt_user', JSON.stringify({
    fullName: authResponse.fullName,
    email: authResponse.email,
    role: authResponse.role,
  }));
}

export function clearAuth() {
  localStorage.removeItem('nt_token');
  localStorage.removeItem('nt_user');
}

export function getErrorMessage(err, fallback = 'Something went wrong.') {
  return err?.response?.data?.message || err?.message || fallback;
}
