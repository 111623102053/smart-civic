export type Role = 'CITIZEN' | 'ADMIN' | 'OFFICER' | 'WORKER';

export type ComplaintStatus =
  | 'SUBMITTED'
  | 'UNDER_VERIFICATION'
  | 'VERIFIED'
  | 'ASSIGNED_TO_DEPARTMENT'
  | 'ASSIGNED_TO_WORKER'
  | 'ACCEPTED'
  | 'IN_PROGRESS'
  | 'COMPLETED_PENDING_REVIEW'
  | 'RESOLVED'
  | 'REJECTED'
  | 'REOPENED'
  | 'ESCALATED'
  | 'ON_HOLD'
  | 'DUPLICATE';

export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface Department {
  id: string;
  name: string;
  nameTa: string;
  code: string;
  description?: string;
  contactEmail?: string;
  contactPhone?: string;
  active?: boolean;
  _count?: { complaints?: number; users?: number; categories?: number };
}

export interface Category {
  id: string;
  name: string;
  nameTa: string;
  code: string;
  icon?: string;
  slaHours: number;
  departmentId: string;
  department?: Pick<Department, 'id' | 'name' | 'nameTa' | 'code'>;
  active?: boolean;
}

export interface UserProfile {
  address?: string | null;
  city?: string | null;
  ward?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: Role;
  status: 'ACTIVE' | 'PENDING' | 'REJECTED' | 'SUSPENDED';
  employeeId?: string | null;
  zone?: string | null;
  skills?: string[];
  departmentId?: string | null;
  department?: Pick<Department, 'id' | 'name' | 'nameTa' | 'code'> | null;
  preferredLanguage?: string;
  approvedAt?: string | null;
  lastLoginAt?: string | null;
  createdAt?: string;
  profile?: UserProfile | null;
}

export interface ComplaintImage {
  id: string;
  url: string;
  kind: 'CITIZEN' | 'PROGRESS' | 'COMPLETION' | 'OFFICER';
  caption?: string | null;
  aiLabel?: string | null;
  aiConfidence?: number | null;
  createdAt?: string;
}

export interface StatusHistoryEntry {
  id: string;
  fromStatus: ComplaintStatus | null;
  toStatus: ComplaintStatus;
  note?: string | null;
  createdAt: string;
  changedBy?: Pick<User, 'id' | 'name' | 'role'> | null;
}

export interface ProgressEntry {
  id: string;
  note: string;
  percent: number;
  createdAt: string;
  worker?: Pick<User, 'id' | 'name'> | null;
}

export interface ComplaintPermissions {
  canVerify: boolean;
  canReject: boolean;
  canAssignDepartment: boolean;
  canAssignWorker: boolean;
  canAccept: boolean;
  canStart: boolean;
  canUpdateProgress: boolean;
  canComplete: boolean;
  canReview: boolean;
  canEscalate: boolean;
  canReopen: boolean;
  canGiveFeedback: boolean;
}

export interface Complaint {
  id: string;
  trackingId: string;
  title: string;
  description: string;
  status: ComplaintStatus;
  priority: Priority;
  prioritySource?: string;
  address?: string | null;
  ward?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  language?: string;
  createdAt: string;
  updatedAt: string;
  dueAt?: string | null;
  resolvedAt?: string | null;
  resolutionNote?: string | null;
  rejectionReason?: string | null;
  isDuplicate?: boolean;
  aiCategory?: string | null;
  aiCategoryConfidence?: number | null;
  aiPriority?: Priority | null;
  aiResolutionHours?: number | null;
  category?: Category | null;
  departmentId?: string | null;
  department?: Pick<Department, 'id' | 'name' | 'nameTa' | 'code' | 'contactEmail' | 'contactPhone'> | null;
  reportedBy?: User | null;
  assignedWorker?: User | null;
  verifiedBy?: Pick<User, 'id' | 'name'> | null;
  images?: ComplaintImage[];
  statusHistory?: StatusHistoryEntry[];
  progress?: ProgressEntry[];
  feedback?: { id: string; rating: number; comment?: string | null; createdAt?: string } | null;
  duplicates?: Array<{
    id: string;
    score: number;
    status: string;
    duplicateOf?: Pick<Complaint, 'id' | 'trackingId' | 'title' | 'status' | 'createdAt'>;
  }>;
  assignments?: Array<{
    id: string;
    status: string;
    note?: string | null;
    assignedAt: string;
    worker?: Pick<User, 'id' | 'name' | 'phone' | 'employeeId'>;
    assignedBy?: Pick<User, 'id' | 'name' | 'role'>;
  }>;
  predictions?: Array<{
    id: string;
    type: string;
    label: string;
    confidence?: number | null;
    model?: string | null;
    createdAt: string;
  }>;
  permissions?: ComplaintPermissions;
}

export interface ComplaintListResponse {
  data: Complaint[];
  meta: { page: number; limit: number; total: number; pages: number };
}

export interface Totals {
  total: number;
  resolved: number;
  pending: number;
  inProgress: number;
  awaitingReview: number;
  rejected: number;
  duplicates: number;
  escalated: number;
  overdue: number;
  resolutionRate: number;
  avgResolutionHours: number;
  active: number;
}

export interface Analytics {
  totals: Totals;
  statusCounts: Record<string, number>;
  statusDistribution: Array<{ status: ComplaintStatus; label: string; count: number }>;
  priorityDistribution: Array<{ priority: Priority; count: number }>;
  categoryStats: Array<{
    id: string;
    code?: string;
    name: string;
    nameTa?: string;
    icon?: string;
    count: number;
    resolved: number;
  }>;
  departmentStats: Array<{
    id: string;
    name: string;
    nameTa: string;
    code: string;
    total: number;
    resolved: number;
    pending: number;
    inProgress: number;
    overdue: number;
    avgResolutionHours: number;
    resolutionRate: number;
  }>;
  monthlyTrend: Array<{ month: string; label: string; complaints: number; resolved: number }>;
  hotspots: Array<{ lat: number; lng: number; count: number; ward?: string; severity?: string }>;
  topWorkers?: Array<{
    id: string;
    name: string;
    employeeId?: string | null;
    tasks: number;
    resolved: number;
    active: number;
    overdue: number;
    rating: number | null;
  }>;
  recent: Array<{
    id?: string;
    trackingId: string;
    title: string;
    status: ComplaintStatus;
    priority: Priority;
    category?: { name: string; nameTa?: string; icon?: string } | null;
    department?: string | null;
    ward?: string | null;
    createdAt: string;
    resolvedAt?: string | null;
  }>;
  updatedAt: string;
  role?: Role;
}

export interface Notification {
  id: string;
  title: string;
  body: string;
  type: string;
  link?: string | null;
  readAt?: string | null;
  createdAt: string;
}
