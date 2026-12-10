/**
 * Security Rule Specification Test Suite (Dirty Dozen Adversarial Matrix)
 * Designed to verify MEMORYLANE firestore.rules invariants against unauthorized
 * access, identity spoofing, shadow fields, PII leaks, and secret peeks.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actor: { uid: string; emailVerified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Memory Read',
    operation: 'get',
    path: '/groups/circle_1/memories/mem_1',
    actor: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Non-Member Group Snooping',
    operation: 'get',
    path: '/groups/circle_1/memories/mem_1',
    actor: { uid: 'outsider_99', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow Field Injection on Memory Create',
    operation: 'create',
    path: '/groups/circle_1/memories/mem_shadow',
    actor: { uid: 'member_1', emailVerified: true },
    payload: { title: 'Trip', isSystemAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Author Spoofing on Memory Create',
    operation: 'create',
    path: '/groups/circle_1/memories/mem_spoof',
    actor: { uid: 'member_1', emailVerified: true },
    payload: { authorId: 'member_2', title: 'Spoofed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Self-Assigned Owner Escalation',
    operation: 'create',
    path: '/groups/circle_1/members/member_2',
    actor: { uid: 'member_2', emailVerified: true },
    payload: { userId: 'member_2', role: 'owner', inviteCode: 'VALID-123' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Blanket Invite Enumeration',
    operation: 'list',
    path: '/groupInvites',
    actor: { uid: 'member_1', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Cross-User PII Read',
    operation: 'get',
    path: '/users/member_1/private/account',
    actor: { uid: 'member_2', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Unverified Email Write',
    operation: 'create',
    path: '/groups/circle_unverified',
    actor: { uid: 'unverified_1', emailVerified: false },
    payload: { name: 'Unverified Circle', ownerId: 'unverified_1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'ID Poisoning with Invalid Chars',
    operation: 'create',
    path: '/groups/bad$id!poison',
    actor: { uid: 'member_1', emailVerified: true },
    payload: { name: 'Poison' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Recipient Peeking Unrevealed Secret Collection',
    operation: 'get',
    path: '/groups/circle_1/secretCollections/bday_surprise',
    actor: { uid: 'birthday_recipient', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value Poisoning Caption Overflow',
    operation: 'update',
    path: '/groups/circle_1/memories/mem_1',
    actor: { uid: 'member_1', emailVerified: true },
    payload: { caption: 'x'.repeat(2000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: '/groups/circle_1/memories/mem_forge',
    actor: { uid: 'member_1', emailVerified: true },
    payload: { createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
];
