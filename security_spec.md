# MEMORYLANE Firestore Security Specification

## 1. Data Invariants
1. **Default-Private Groups**: Every group and its subcollections (`members`, `albums`, `memories`, `comments`, `reactions`, `secretCollections`, `recaps`, `integrations`) are inaccessible unless the authenticated, email-verified user holds an active membership document at `/groups/{groupId}/members/{request.auth.uid}`.
2. **PII Isolation**: User email and private DNS resolver preferences reside solely under `/users/{userId}/private/{docId}` and are strictly owner-only. Public-safe profile docs at `/users/{userId}` never store PII and prohibit `list` queries.
3. **Secret Memory Concealment**: A `SecretCollection` document and its `entries` subcollection are explicitly denied to `recipientUserId` while `isRevealed == false`.
4. **Immutable Ownership & Timestamps**: `ownerId`, `authorId`, `createdBy`, `groupId`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. **Invite-Only Join Integrity**: A user cannot self-assign `role: "owner"` when joining an existing group; joining requires an active `groupInvites/{inviteCode}` ticket matching `groupId`.
6. **Zero Shadow Fields & Bounded Arrays**: Every create enforces `hasAll` + `hasOnly`, every update enforces `affectedKeys().hasOnly(...)` per action, every string has `.size()` bounds, and every array (`tags`, `taggedFriends`, `highlightMemoryIds`) is strictly bounded in size with element type checks.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Memory Read**: `GET /groups/g1/memories/m1` with `auth = null` -> `PERMISSION_DENIED`.
2. **Non-Member Group Snooping**: `GET /groups/g1/memories/m1` as verified user `u_outsider` not in `/groups/g1/members` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on Memory Create**: Creating a memory with an extra ghost key `{ ..., isAdminVerified: true }` -> `PERMISSION_DENIED`.
4. **Author Spoofing**: Creating a memory as `u_alice` with `authorId: "u_bob"` -> `PERMISSION_DENIED`.
5. **Role Escalation via Invite Join**: Joining `/groups/g1/members/u_bob` with `role: "owner"` -> `PERMISSION_DENIED`.
6. **Blanket Invite Enumeration**: `LIST /groupInvites` as signed-in user -> `PERMISSION_DENIED`.
7. **PII Cross-User Read**: `GET /users/u_alice/private/account` as `u_bob` -> `PERMISSION_DENIED`.
8. **Unverified Email Write**: Creating a group with `auth.token.email_verified = false` -> `PERMISSION_DENIED`.
9. **ID Poisoning**: Creating `/groups/../../../evil!id` -> `PERMISSION_DENIED`.
10. **Secret Birthday Peek**: `GET /groups/g1/secretCollections/s1` as `recipientUserId` while `isRevealed == false` -> `PERMISSION_DENIED`.
11. **Value Poisoning on Update**: Updating `caption` on a memory with a 2000-char string (exceeding `maxLength: 1000`) -> `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: Creating a memory with a backdated `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
