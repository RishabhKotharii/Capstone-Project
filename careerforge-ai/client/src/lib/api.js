import axios from 'axios';
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000',
  // AI-backed requests on a free model can take a while; give them room before failing.
  timeout: 120000,
});
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('careerforge-token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
api.interceptors.response.use(
  (r) => r,
  (e) => {
    if (e.response?.status === 401) {
      localStorage.removeItem('careerforge-token');
      window.dispatchEvent(new Event('careerforge:logout'));
    }
    return Promise.reject(e);
  },
);
export const errorMessage = (e) =>
  e.response?.data?.error?.message || e.message || 'Something went wrong. Please try again.';
