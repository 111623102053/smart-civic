import { BadRequestException } from '@nestjs/common';
import { ComplaintStatus } from '@prisma/client';

/**
 * The single source of truth for complaint lifecycle transitions.
 * Every write path uses this map; clients can never force an invalid status.
 */
export const TRANSITIONS: Record<ComplaintStatus, ComplaintStatus[]> = {
  SUBMITTED: [
    ComplaintStatus.UNDER_VERIFICATION,
    ComplaintStatus.VERIFIED,
    ComplaintStatus.REJECTED,
    ComplaintStatus.DUPLICATE,
  ],
  UNDER_VERIFICATION: [
    ComplaintStatus.VERIFIED,
    ComplaintStatus.REJECTED,
    ComplaintStatus.DUPLICATE,
  ],
  VERIFIED: [ComplaintStatus.ASSIGNED_TO_DEPARTMENT, ComplaintStatus.REJECTED, ComplaintStatus.DUPLICATE],
  ASSIGNED_TO_DEPARTMENT: [
    ComplaintStatus.ASSIGNED_TO_WORKER,
    ComplaintStatus.ON_HOLD,
    ComplaintStatus.ESCALATED,
    ComplaintStatus.REJECTED,
  ],
  ASSIGNED_TO_WORKER: [
    ComplaintStatus.ACCEPTED,
    ComplaintStatus.ASSIGNED_TO_DEPARTMENT,
    ComplaintStatus.ESCALATED,
    ComplaintStatus.ON_HOLD,
  ],
  ACCEPTED: [ComplaintStatus.IN_PROGRESS, ComplaintStatus.ON_HOLD, ComplaintStatus.ESCALATED],
  IN_PROGRESS: [
    ComplaintStatus.COMPLETED_PENDING_REVIEW,
    ComplaintStatus.ON_HOLD,
    ComplaintStatus.ESCALATED,
  ],
  COMPLETED_PENDING_REVIEW: [
    ComplaintStatus.RESOLVED,
    ComplaintStatus.IN_PROGRESS,
    ComplaintStatus.REOPENED,
  ],
  RESOLVED: [ComplaintStatus.REOPENED],
  REJECTED: [ComplaintStatus.REOPENED],
  REOPENED: [
    ComplaintStatus.UNDER_VERIFICATION,
    ComplaintStatus.VERIFIED,
    ComplaintStatus.ASSIGNED_TO_DEPARTMENT,
    ComplaintStatus.ASSIGNED_TO_WORKER,
  ],
  ESCALATED: [ComplaintStatus.ASSIGNED_TO_DEPARTMENT, ComplaintStatus.IN_PROGRESS, ComplaintStatus.ON_HOLD],
  ON_HOLD: [ComplaintStatus.ASSIGNED_TO_DEPARTMENT, ComplaintStatus.IN_PROGRESS, ComplaintStatus.ESCALATED],
  DUPLICATE: [ComplaintStatus.REOPENED],
};

export function assertTransition(
  from: ComplaintStatus,
  to: ComplaintStatus,
  allowedFrom?: ComplaintStatus[],
) {
  if (allowedFrom && !allowedFrom.includes(from)) {
    throw new BadRequestException(
      `This action is not allowed while the complaint is ${from.replaceAll('_', ' ').toLowerCase()}`,
    );
  }
  if (!TRANSITIONS[from]?.includes(to)) {
    throw new BadRequestException(
      `Invalid status transition: ${from} → ${to}`,
    );
  }
}

export const ACTIVE_STATUSES: ComplaintStatus[] = [
  ComplaintStatus.SUBMITTED,
  ComplaintStatus.UNDER_VERIFICATION,
  ComplaintStatus.VERIFIED,
  ComplaintStatus.ASSIGNED_TO_DEPARTMENT,
  ComplaintStatus.ASSIGNED_TO_WORKER,
  ComplaintStatus.ACCEPTED,
  ComplaintStatus.IN_PROGRESS,
  ComplaintStatus.COMPLETED_PENDING_REVIEW,
  ComplaintStatus.REOPENED,
  ComplaintStatus.ESCALATED,
  ComplaintStatus.ON_HOLD,
];

export const PENDING_STATUSES: ComplaintStatus[] = [
  ComplaintStatus.SUBMITTED,
  ComplaintStatus.UNDER_VERIFICATION,
  ComplaintStatus.VERIFIED,
  ComplaintStatus.ASSIGNED_TO_DEPARTMENT,
  ComplaintStatus.ASSIGNED_TO_WORKER,
  ComplaintStatus.ACCEPTED,
  ComplaintStatus.REOPENED,
  ComplaintStatus.ESCALATED,
  ComplaintStatus.ON_HOLD,
];
