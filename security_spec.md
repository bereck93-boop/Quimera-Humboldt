# Security Specification — QUIMERA Control de Acceso

## 1. Data Invariants
1. **Verified Operator Access Only**: No anonymous or unauthenticated read/write is permitted anywhere in the database (`request.auth != null && request.auth.token.email_verified == true`). Only the bootstrapped administrator (`bereck93@gmail.com`), explicit `admins/{uid}` documents, or accounts listed in `authorized_users/{email}` can read or mutate operational collections.
2. **Immutable Ownership & Timestamps**: On document creation, `createdByUid` (when provided) must strictly match `request.auth.uid`. On update, `createdByUid` and `createdAt` must remain immutable (`incoming().createdByUid == existing().createdByUid`).
3. **Path Variable Hardening**: Every single-document operation (`get`, `create`, `update`, `delete`) validates document IDs via `isValidId()` (`^[a-zA-Z0-9_-]+$`, max 128 chars) or `isValidEmailId()` for `authorized_users`.
4. **Anti-Update-Gap & Strict Schema Blueprints**: Every write (create and update) runs through `isValid[Entity](incoming())`, enforcing required keys, allowlisted keys via `hasOnly()`, strict types, enum values, bounded array sizes, and max string lengths. Updates partition permissions with `affectedKeys().hasOnly(...)` or `isAdmin()`.
5. **Immutable Audit Trail**: Entries in `auditoria/{auditId}` are append-only for operators (`allow update: if false;`) and can only be deleted by `isAdmin()`.
6. **Privilege Escalation Prevention**: `admins/{uid}` is read-only for clients (`allow write: if false;`), and only `isAdmin()` can add or remove entries in `authorized_users/{userEmail}`.

## 2. The "Dirty Dozen" Attack Payloads (All Expected: `PERMISSION_DENIED`)
1. **Unauthenticated List Read**: Unauthenticated client runs `getDocs(collection(db, "colaboradores"))`.
2. **Email Spoofing (`email_verified: false`)**: Attacker signs in with token `{ email: "bereck93@gmail.com", email_verified: false }` and attempts to read `master_settings/global`.
3. **Unauthorized Signed-In Operator**: Signed-in verified user `stranger@example.com` not in `authorized_users` attempts to read or create in `colaboradores`.
4. **Shadow / Ghost Field Injection (Create)**: Authorized operator creates a `colaboradores` doc containing an extra field `{ ..., isVerifiedAdmin: true }`.
5. **Shadow / Ghost Field Injection (Update)**: Authorized operator updates `vird_card/{id}` injecting `{ estatus: "Recibido", bypassPin: true }`.
6. **ID Poisoning**: Authorized operator attempts `setDoc(doc(db, "radios", "bad/../../id$" + "a".repeat(200)), validRadioPayload)`.
7. **Author UID Spoofing**: Authorized operator creates a `toyota` record with `{ ..., createdByUid: "someone-elses-uid" }`.
8. **Immutable Field Mutation**: Authorized operator updates `colaboradores/{id}` changing `createdByUid` or `createdAt`.
9. **Value Poisoning / Type Mismatch**: Authorized operator updates `gasolina/{id}` with `{ cantidad: "not-a-number" }` or `{ cantidad: -500 }`.
10. **Audit Log Tampering**: Authorized non-admin operator tries `updateDoc(doc(db, "auditoria", auditId), { accionRealizada: "tampered" })` or `deleteDoc(...)`.
11. **Self-Assigned Admin Escalation**: Non-admin operator attempts `setDoc(doc(db, "admins", myUid), { role: "admin" })` or `setDoc(doc(db, "authorized_users", "attacker@evil.com"), ...)`.
12. **Master Settings List Enumeration / Unbounded Array Exhaustion**: Operator tries `getDocs(collection(db, "master_settings"))` (`list: if false`) or sends `detalles` array with > 100 entries to `recorridos`.
