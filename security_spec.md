# Security Specification — Zhuyin Travelers Multiplayer (Firestore)

## 1. Data Invariants
1. **No PII in Firestore**: Room and action documents contain only display nicknames, game state, and Firebase Auth UIDs (`hostUid`, `memberUids`, `actorUid`). No emails, phone numbers, or addresses are stored.
2. **Verified Identity Required**: Every read and write requires an authenticated user with `request.auth.token.email_verified == true`.
3. **Host Authority & Immutability**: `hostUid`, `code`, and `createdAt` are immutable after creation. Only the Host may start battles, update battle state, manage bots, change stage/mode/dictionary settings, or close the room.
4. **Master Gate on Subcollections**: An action in `/rooms/{roomCode}/actions/{actionId}` can only exist for an existing parent `/rooms/{roomCode}` whose `status != 'closed'` and where `request.auth.uid in parent.data.memberUids`. Leaving the room immediately revokes all action access.
5. **Bounded Seats**: `memberUids` and `slots` are strictly bounded to `1 <= size <= 4`.
6. **Terminal State Lock**: Once `status == 'closed'`, no subsequent updates are allowed on `/rooms/{roomCode}`.
7. **Temporal Integrity**: `createdAt == request.time` on creation and `updatedAt == request.time` on every mutation.
8. **Strict Action-Based Updates**: Guests may only perform `join` (adding only themselves in `lobby` when `slots.size() < 4`) or `leave` (removing only themselves from `memberUids` and `slots`), affecting only `['memberUids', 'slots', 'updatedAt']`.

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Unverified Email Spoofing**: Authenticated user with `email_verified: false` tries to create `/rooms/4829`.
2. **Host Identity Spoofing on Create**: User `uid_attacker` creates `/rooms/4829` with `hostUid: "uid_victim"`.
3. **Shadow Field Injection on Room Create**: Valid room create payload plus extra ghost field `isAdminRoom: true`.
4. **Oversized Room Code / ID Poisoning**: Creating `/rooms/invalid_room_id_with_letters` or 500-char room ID.
5. **Client Timestamp Forgery**: Creating `/rooms/4829` with hardcoded past `createdAt` instead of `request.time`.
6. **Guest Privilege Escalation (Battle Tampering)**: Non-host member tries to update `battle` or `status` on `/rooms/4829`.
7. **Guest Impersonation on Join**: User `uid_b` joins `/rooms/4829` while injecting `uid_c` into `memberUids` instead of only adding `uid_b`.
8. **Seat Overflow Attack**: Joining `/rooms/4829` when `slots.size() == 4`, pushing `slots.size()` to 5.
9. **Terminal State Resurrection**: Host tries to update `/rooms/4829` after `status` has transitioned to `'closed'`.
10. **Non-Member Subcollection Injection (Master Gate Bypass)**: User not in `rooms/4829.memberUids` creates `/rooms/4829/actions/act_1`.
11. **Action Actor Spoofing**: Room member `uid_b` creates `/rooms/4829/actions/act_2` with `actorUid: "uid_host"`.
12. **Unscoped List Scraping**: Authenticated user queries `rooms` without filtering `isPublic == true` or `memberUids array-contains uid` when private/closed rooms exist.
