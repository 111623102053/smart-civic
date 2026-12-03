import { Role } from '@prisma/client';
import { csvEscape, haversineKm, makeTrackingId, roleLabel } from './utils';

describe('shared utilities', () => {
  it('generates tracking IDs in the public SC-YY-XXXXXX format', () => {
    const id = makeTrackingId();
    expect(id).toMatch(/^SC-\d{2}-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  });

  it('generates distinct tracking IDs', () => {
    const ids = new Set(Array.from({ length: 50 }, () => makeTrackingId()));
    expect(ids.size).toBe(50);
  });

  it('calculates Chennai-scale distances in kilometres', () => {
    const distance = haversineKm(13.0827, 80.2707, 13.0569, 80.2425);
    expect(distance).toBeGreaterThan(3);
    expect(distance).toBeLessThan(6);
  });

  it('returns zero distance for the same point', () => {
    expect(haversineKm(13.0827, 80.2707, 13.0827, 80.2707)).toBe(0);
  });

  it('escapes CSV fields safely', () => {
    expect(csvEscape('plain')).toBe('plain');
    expect(csvEscape('has, comma')).toBe('"has, comma"');
    expect(csvEscape('line\nbreak')).toBe('"line\nbreak"');
    expect(csvEscape('say "hello"')).toBe('"say ""hello"""');
    expect(csvEscape(null)).toBe('');
  });

  it('produces human-readable role labels', () => {
    expect(roleLabel(Role.CITIZEN)).toBe('Citizen');
    expect(roleLabel(Role.ADMIN)).toBe('Administrator');
    expect(roleLabel(Role.OFFICER)).toBe('Department Officer');
    expect(roleLabel(Role.WORKER)).toBe('Field Worker');
  });
});
