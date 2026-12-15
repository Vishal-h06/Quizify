# QuizMaster Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **No Self-Assigned Admin**: Public user registration in `users/{uid}` may only set `role: 'player'` unless the verified account matches the bootstrap admin email (`surajamrocksat@gmail.com`). Players cannot mutate `role` on update.
2. **PII Isolation**: User email addresses reside exclusively in `userPrivate/{uid}`, readable/writable only by `isOwner(uid)` or `isAdmin()`. Public leaderboard and friend queries never expose emails.
3. **Answer-Key Isolation**: `questionKeys/{questionId}` cannot be listed by non-admins, and `get` is denied to players unless an atomic `userAnswerUnlocks/{uid}_{questionId}` document exists proving the player first locked an immutable `answerLocks/{uid}_{sessionId}_{questionId}` choice.
4. **Atomic Unlock Enforcement**: Writing `userAnswerUnlocks/{uid}_{questionId}` requires `existsAfter(...)` on the corresponding `answerLocks/{uid}_{sessionId}_{questionId}` in the same commit.
5. **One Daily Attempt Per Day**: `dailyAttempts/{uid}_{YYYY-MM-DD}` is create-only for verified owners with deterministic ID enforcement and cannot be updated or deleted by players.
6. **Immutable Match Records**: `gameSessions/{sessionId}`, `answerLocks/{lockId}`, and `leaderboardEntries/{entryId}` cannot be edited or deleted by players after creation.
7. **Temporal & Volumetric Integrity**: All timestamps must equal `request.time`, all strings enforce `.size()` bounds, all arrays enforce `.size()` bounds, and all single-doc IDs pass `isValidId()`.

## 2. Dirty Dozen Malicious Payloads (All Must Return PERMISSION_DENIED)
1. **Role Escalation on Create**: Creating `users/u1` with `{ role: 'admin' }` as non-bootstrap user.
2. **Role Escalation on Update**: Updating `users/u1` to set `role: 'admin'`.
3. **Shadow Field Injection**: Updating `users/u1` with an undeclared ghost key `{ isVerifiedVip: true }`.
4. **Cross-User PII Read**: Authenticated `u2` calling `get` on `userPrivate/u1`.
5. **Email Spoofing**: Unverified account (`email_verified: false`) matching admin email trying to write `questions/q1`.
6. **Pre-Answer Key Peek**: Player calling `get` on `questionKeys/q1` before locking an answer.
7. **Key Collection Scraping**: Player calling `list` on `questionKeys`.
8. **Forged Unlock Without Answer Lock**: Player creating `userAnswerUnlocks/u1_q1` without an atomic `answerLocks/u1_s1_q1` write.
9. **Answer Lock Mutation**: Player attempting `update` on `answerLocks/u1_s1_q1` to change `selectedIndex`.
10. **Daily Challenge Replay**: Player attempting `update` or `delete` on `dailyAttempts/u1_2026-12-08`.
11. **Identity Spoofing on Leaderboard**: `u1` creating `leaderboardEntries/e1` with `uid: 'u2'`.
12. **Resource Poisoning / Oversized ID**: Writing a 200-char document ID or a 50KB `username` string.
