import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  headers: { 'Content-Type': 'application/json' },
});

const CONNECTION_MESSAGE = 'Connection problem. Check your internet connection and try again.';

api.interceptors.request.use((config) => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const error = new Error(CONNECTION_MESSAGE);
    error.isConnectionError = true;
    return Promise.reject(error);
  }
  const url = config.url || '';
  const adminToken = localStorage.getItem('remindme_admin_token');
  const userToken = localStorage.getItem('remindme_token');
  const token = url.startsWith('/admin') ? adminToken : userToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (!error.response || error.code === 'ERR_NETWORK' || error.code === 'ECONNABORTED') {
      error.message = CONNECTION_MESSAGE;
      error.isConnectionError = true;
    }
    return Promise.reject(error);
  }
);

export const getRequestError = (error, fallback) =>
  error?.response?.data?.message || error?.message || fallback;

export const getAppConfig = () => api.get('/config').then(({ data }) => data);

export const getStoredUser = () => {
  try { return JSON.parse(localStorage.getItem('remindme_user') || 'null'); } catch { return null; }
};
export const setSession = (token, user) => {
  localStorage.setItem('remindme_token', token);
  localStorage.setItem('remindme_user', JSON.stringify(user));
};
export const clearSession = () => {
  localStorage.removeItem('remindme_token');
  localStorage.removeItem('remindme_user');
};
export const setAdminSession = (token, admin) => {
  localStorage.setItem('remindme_admin_token', token);
  localStorage.setItem('remindme_admin', JSON.stringify(admin));
};
export const clearAdminSession = () => {
  localStorage.removeItem('remindme_admin_token');
  localStorage.removeItem('remindme_admin');
};
export const getStoredAdmin = () => {
  try { return JSON.parse(localStorage.getItem('remindme_admin') || 'null'); } catch { return null; }
};
export const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());

export default api;