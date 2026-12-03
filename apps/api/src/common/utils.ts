import { Role } from '@prisma/client';

export function publicUserSelect() {
  return {
    id: true,
    name: true,
    email: true,
    phone: true,
    role: true,
    status: true,
    employeeId: true,
    zone: true,
    skills: true,
    departmentId: true,
    preferredLanguage: true,
    approvedAt: true,
    lastLoginAt: true,
    createdAt: true,
    profile: true,
    department: { select: { id: true, name: true, nameTa: true, code: true } },
  } as const;
}

export function makeTrackingId() {
  const year = new Date().getFullYear().toString().slice(-2);
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `SC-${year}-${suffix}`;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function roleLabel(role: Role) {
  return { CITIZEN: 'Citizen', ADMIN: 'Administrator', OFFICER: 'Department Officer', WORKER: 'Field Worker' }[role];
}

export function csvEscape(value: unknown) {
  const s = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replaceAll('"', '""')}"`;
  return s;
}
