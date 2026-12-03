import axios, { AxiosError, AxiosRequestConfig } from 'axios';
import type {
  Analytics,
  Category,
  Complaint,
  ComplaintListResponse,
  Department,
  Notification,
  User,
} from './types';

export const ACCESS_KEY = 'smartcivic.access';
export const REFRESH_KEY = 'smartcivic.refresh';
export const USER_KEY = 'smartcivic.user';

export const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');

export const api = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
  timeout: 30_000,
});

let refreshPromise: Promise<string | null> | null = null;

export function getStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export function storeSession(accessToken: string, refreshToken: string, user: User) {
  localStorage.setItem(ACCESS_KEY, accessToken);
  localStorage.setItem(REFRESH_KEY, refreshToken);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(USER_KEY);
}

export function roleHome(role?: string | null) {
  switch (role) {
    case 'ADMIN':
      return '/admin/dashboard';
    case 'OFFICER':
      return '/officer/dashboard';
    case 'WORKER':
      return '/worker/dashboard';
    case 'CITIZEN':
      return '/citizen/dashboard';
    default:
      return '/';
  }
}

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = localStorage.getItem(REFRESH_KEY);
  if (!refreshToken) return null;
  try {
    const { data } = await axios.post(`${API_BASE}/auth/refresh`, { refreshToken });
    if (data?.accessToken) {
      localStorage.setItem(ACCESS_KEY, data.accessToken);
      if (data.refreshToken) localStorage.setItem(REFRESH_KEY, data.refreshToken);
      if (data.user) localStorage.setItem(USER_KEY, JSON.stringify(data.user));
      return data.accessToken as string;
    }
    return null;
  } catch {
    clearSession();
    return null;
  }
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(ACCESS_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as (AxiosRequestConfig & { _retried?: boolean }) | undefined;
    const isAuthCall = original?.url?.includes('/auth/login') || original?.url?.includes('/auth/refresh');
    if (error.response?.status === 401 && original && !original._retried && !isAuthCall) {
      original._retried = true;
      refreshPromise = refreshPromise || refreshAccessToken();
      const token = await refreshPromise;
      refreshPromise = null;
      if (token) {
        original.headers = { ...original.headers, Authorization: `Bearer ${token}` };
        return api.request(original);
      }
    }
    return Promise.reject(error);
  },
);

export function apiErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.') {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string | string[]; error?: string } | undefined;
    if (Array.isArray(data?.message)) return data.message.join(', ');
    if (data?.message) return data.message;
    if (data?.error) return data.error;
    if (error.code === 'ERR_NETWORK') return 'Cannot reach the server. Check your connection and try again.';
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

// ── Auth ────────────────────────────────────────────────────────────────────
export interface LoginPayload {
  email: string;
  password: string;
  role: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  phone?: string;
  preferredLanguage?: 'en' | 'ta';
  departmentId?: string;
  employeeId?: string;
  zone?: string;
  address?: string;
  city?: string;
  inviteCode?: string;
}

export const authApi = {
  login: (payload: LoginPayload) => api.post('/auth/login', payload).then((r) => r.data),
  register: (role: string, payload: RegisterPayload) =>
    api.post(`/auth/register/${role}`, payload).then((r) => r.data),
  me: () => api.get<User>('/auth/me').then((r) => r.data),
  updateProfile: (payload: object) => api.patch('/auth/me', payload).then((r) => r.data),
  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    api.post('/auth/change-password', payload).then((r) => r.data),
  logout: (refreshToken: string) => api.post('/auth/logout', { refreshToken }).then((r) => r.data),
};

// ── Complaints ──────────────────────────────────────────────────────────────
export interface ComplaintQuery {
  status?: string;
  priority?: string;
  categoryId?: string;
  departmentId?: string;
  search?: string;
  overdue?: string;
  unassigned?: string;
  page?: number;
  limit?: number;
  sort?: string;
  order?: string;
}

export const complaintsApi = {
  list: (params: ComplaintQuery = {}) =>
    api.get<ComplaintListResponse>('/complaints', { params }).then((r) => r.data),
  get: (id: string) => api.get<Complaint>(`/complaints/${id}`).then((r) => r.data),
  create: (payload: Record<string, unknown>) => api.post<Complaint>('/complaints', payload).then((r) => r.data),
  track: (trackingId: string) => api.get(`/complaints/track/${trackingId}`).then((r) => r.data),
  nearby: (lat: number, lng: number, radius = 5, limit = 50) =>
    api.get('/complaints/nearby', { params: { lat, lng, radius, limit } }).then((r) => r.data),
  verify: (id: string, note?: string) => api.patch(`/complaints/${id}/verify`, { note }).then((r) => r.data),
  reject: (id: string, reason: string) =>
    api.patch(`/complaints/${id}/reject`, { reason }).then((r) => r.data),
  assignDepartment: (id: string, payload: Record<string, unknown>) =>
    api.patch(`/complaints/${id}/assign-department`, payload).then((r) => r.data),
  assignWorker: (id: string, payload: { workerId: string; note?: string }) =>
    api.patch(`/complaints/${id}/assign-worker`, payload).then((r) => r.data),
  accept: (id: string) => api.patch(`/complaints/${id}/accept`).then((r) => r.data),
  start: (id: string) => api.patch(`/complaints/${id}/start`).then((r) => r.data),
  progress: (id: string, payload: { note: string; percent: number; imageUrls?: string[] }) =>
    api.post(`/complaints/${id}/progress`, payload).then((r) => r.data),
  complete: (id: string, payload: { remarks: string; imageUrls: string[] }) =>
    api.post(`/complaints/${id}/complete`, payload).then((r) => r.data),
  review: (id: string, payload: { approve: boolean; reason?: string; resolutionNote?: string }) =>
    api.patch(`/complaints/${id}/review`, payload).then((r) => r.data),
  reopen: (id: string, reason: string) =>
    api.patch(`/complaints/${id}/reopen`, { reason }).then((r) => r.data),
  escalate: (id: string, reason: string) =>
    api.patch(`/complaints/${id}/escalate`, { reason }).then((r) => r.data),
  hold: (id: string, reason: string) => api.patch(`/complaints/${id}/hold`, { reason }).then((r) => r.data),
  feedback: (id: string, payload: { rating: number; comment?: string }) =>
    api.post(`/complaints/${id}/feedback`, payload).then((r) => r.data),
  reviewDuplicate: (id: string, duplicateId: string, decision: 'CONFIRM' | 'DISMISS', note?: string) =>
    api.patch(`/complaints/${id}/duplicates/${duplicateId}/review`, { decision, note }).then((r) => r.data),
};

// ── Catalog & analytics ─────────────────────────────────────────────────────
export const catalogApi = {
  departments: (includeInactive = false) =>
    api.get<Department[]>('/departments', { params: { includeInactive } }).then((r) => r.data),
  categories: (includeInactive = false) =>
    api.get<Category[]>('/categories', { params: { includeInactive } }).then((r) => r.data),
  createDepartment: (payload: Record<string, unknown>) =>
    api.post<Department>('/departments', payload).then((r) => r.data),
  updateDepartment: (id: string, payload: Record<string, unknown>) =>
    api.patch<Department>(`/departments/${id}`, payload).then((r) => r.data),
  deleteDepartment: (id: string) => api.delete(`/departments/${id}`).then((r) => r.data),
  createCategory: (payload: Record<string, unknown>) =>
    api.post<Category>('/categories', payload).then((r) => r.data),
  updateCategory: (id: string, payload: Record<string, unknown>) =>
    api.patch<Category>(`/categories/${id}`, payload).then((r) => r.data),
  deleteCategory: (id: string) => api.delete(`/categories/${id}`).then((r) => r.data),
};

export const analyticsApi = {
  public: () => api.get<Analytics>('/analytics/public').then((r) => r.data),
  overview: () => api.get<Analytics>('/analytics/overview').then((r) => r.data),
  departments: () => api.get<Analytics['departmentStats']>('/analytics/departments').then((r) => r.data),
  insights: (language: string) =>
    api.get<{ narrative: string; generatedAt: string }>('/analytics/insights', { params: { language } }).then((r) => r.data),
};

export async function downloadComplaintsCsv() {
  const response = await api.get('/analytics/export/complaints', { responseType: 'blob' });
  const url = URL.createObjectURL(response.data as Blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `smart-civic-complaints-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// ── Notifications ───────────────────────────────────────────────────────────
export const notificationsApi = {
  list: (limit = 30) =>
    api.get<{ data: Notification[]; unread: number }>('/notifications', { params: { limit } }).then((r) => r.data),
  unread: () => api.get<{ count: number }>('/notifications/unread-count').then((r) => r.data),
  markRead: (id: string) => api.patch(`/notifications/${id}/read`).then((r) => r.data),
  markAll: () => api.patch('/notifications/read-all').then((r) => r.data),
};

// ── Users ───────────────────────────────────────────────────────────────────
export const usersApi = {
  list: (params: Record<string, unknown> = {}) => api.get('/users', { params }).then((r) => r.data),
  stats: () => api.get('/users/stats').then((r) => r.data),
  workers: (search?: string, departmentId?: string) =>
    api.get<User[]>('/users/workers', { params: { search, departmentId } }).then((r) => r.data),
  get: (id: string) => api.get<User>(`/users/${id}`).then((r) => r.data),
  setStatus: (id: string, status: string, reason?: string) =>
    api.patch(`/users/${id}/status`, { status, reason }).then((r) => r.data),
  update: (id: string, payload: Record<string, unknown>) => api.patch(`/users/${id}`, payload).then((r) => r.data),
};

// ── AI ──────────────────────────────────────────────────────────────────────
export const aiApi = {
  analyze: (payload: { title: string; description: string; language?: string }) =>
    api.post('/ai/analyze', payload).then((r) => r.data),
  chat: (payload: { message: string; language: string; sessionId?: string }) =>
    api.post<{ sessionId: string; reply: string; model: string }>('/ai/chat', payload).then((r) => r.data),
  transcribe: (file: Blob, language: string) => {
    const form = new FormData();
    form.append('audio', file, 'recording.webm');
    form.append('language', language);
    return api.post('/ai/transcribe', form, { headers: { 'Content-Type': 'multipart/form-data' } }).then((r) => r.data);
  },
};

export interface UploadedFile {
  filename: string;
  size: number;
  mimetype: string;
  path: string;
  url: string;
}

export const uploadsApi = {
  upload: (files: File[]) => {
    const form = new FormData();
    for (const file of files) form.append('files', file);
    return api
      .post<{ files: UploadedFile[] }>('/uploads/images', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data.files);
  },
};

export const workerApi = {
  updateLocation: (payload: { latitude: number; longitude: number; accuracy?: number }) =>
    api.post('/worker/location', payload).then((r) => r.data),
};

export const auditApi = {
  list: (params: Record<string, unknown> = {}) => api.get('/audit', { params }).then((r) => r.data),
};
