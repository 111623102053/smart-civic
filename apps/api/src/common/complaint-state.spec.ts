import { BadRequestException } from '@nestjs/common';
import { ComplaintStatus } from '@prisma/client';
import { ACTIVE_STATUSES, PENDING_STATUSES, TRANSITIONS, assertTransition } from './complaint-state';

describe('complaint lifecycle state machine', () => {
  it('defines a transition entry for every status', () => {
    expect(Object.keys(TRANSITIONS).sort()).toEqual(Object.values(ComplaintStatus).sort());
  });

  it('walks the happy path from submitted to resolved', () => {
    const path = [
      ComplaintStatus.SUBMITTED,
      ComplaintStatus.VERIFIED,
      ComplaintStatus.ASSIGNED_TO_DEPARTMENT,
      ComplaintStatus.ASSIGNED_TO_WORKER,
      ComplaintStatus.ACCEPTED,
      ComplaintStatus.IN_PROGRESS,
      ComplaintStatus.COMPLETED_PENDING_REVIEW,
      ComplaintStatus.RESOLVED,
    ];

    for (let index = 0; index < path.length - 1; index += 1) {
      expect(() => assertTransition(path[index], path[index + 1])).not.toThrow();
    }
  });

  it('rejects a worker jumping straight to resolved', () => {
    expect(() =>
      assertTransition(ComplaintStatus.IN_PROGRESS, ComplaintStatus.RESOLVED),
    ).toThrow(BadRequestException);
  });

  it('requires completion review before resolving', () => {
    expect(() =>
      assertTransition(ComplaintStatus.COMPLETED_PENDING_REVIEW, ComplaintStatus.RESOLVED),
    ).not.toThrow();
    expect(() =>
      assertTransition(ComplaintStatus.IN_PROGRESS, ComplaintStatus.RESOLVED),
    ).toThrow(/Invalid status transition/);
  });

  it('allows a citizen to reopen a resolved complaint', () => {
    expect(() => assertTransition(ComplaintStatus.RESOLVED, ComplaintStatus.REOPENED)).not.toThrow();
  });

  it('enforces action-specific source statuses', () => {
    expect(() =>
      assertTransition(ComplaintStatus.ASSIGNED_TO_WORKER, ComplaintStatus.ACCEPTED, [
        ComplaintStatus.ASSIGNED_TO_WORKER,
      ]),
    ).not.toThrow();

    expect(() =>
      assertTransition(ComplaintStatus.IN_PROGRESS, ComplaintStatus.COMPLETED_PENDING_REVIEW, [
        ComplaintStatus.ACCEPTED,
        ComplaintStatus.IN_PROGRESS,
      ]),
    ).not.toThrow();

    expect(() =>
      assertTransition(ComplaintStatus.SUBMITTED, ComplaintStatus.ACCEPTED, [
        ComplaintStatus.ASSIGNED_TO_WORKER,
      ]),
    ).toThrow(/not allowed while the complaint is submitted/);
  });

  it('keeps resolved, rejected and duplicate out of the active queue', () => {
    expect(ACTIVE_STATUSES).not.toContain(ComplaintStatus.RESOLVED);
    expect(ACTIVE_STATUSES).not.toContain(ComplaintStatus.REJECTED);
    expect(ACTIVE_STATUSES).not.toContain(ComplaintStatus.DUPLICATE);
    expect(ACTIVE_STATUSES).toContain(ComplaintStatus.COMPLETED_PENDING_REVIEW);
  });

  it('treats escalated and held complaints as pending work', () => {
    expect(PENDING_STATUSES).toContain(ComplaintStatus.ESCALATED);
    expect(PENDING_STATUSES).toContain(ComplaintStatus.ON_HOLD);
  });
});
