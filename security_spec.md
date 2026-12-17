# Security Specification — Simples Agenda

## 1. Data Invariants
1. **PII Isolation**: Customer PII (`clients`, `appointments`, `whatsappLogs`, `barbers/{id}/private/info`) is strictly unreadable by unauthenticated clients. Public booking pages only read non-PII collections (`settings/public`, `barbers`, `services`, `resources`, `publicSlots`, and single-token lookup `appointmentTokens/{tokenId}`).
2. **No Self-Assigned Roles**: Staff roles (`admin`, `barber`) in `users/{uid}` cannot be self-elevated. Only the verified bootstrapped admin email (`contatoscormecial@gmail.com`) or an existing admin can write `admins/{uid}` or `staffInvites/{email}`.
3. **Atomic Slot Locking**: Every public booking must atomically lock a deterministic `publicSlots/{slotId}` and require `lgpdConsent == true`.
4. **Immutable Audit Fields**: `createdAt` is verified against `request.time` on creation and immutable on updates; `updatedAt` must equal `request.time` on mutations.
5. **Terminal State Protection**: Completed or cancelled `appointmentTokens` cannot be altered by unauthenticated users; staff/admins manage internal lifecycle states.
6. **Strict Schema Enforcement**: All writes use `keys().hasAll(...)` + `keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` + `isValid*()` on update.

## 2. Dirty Dozen Payloads (Expected: PERMISSION_DENIED)
1. **Role Escalation**: Uninvited user creates `users/{uid}` with `role: "admin"`.
2. **Email Spoof Admin**: User with `email: "contatoscormecial@gmail.com"` and `email_verified: false` tries to write `admins/{uid}`.
3. **Shadow Field Injection**: Creating an `appointment` with extra ghost field `isVerified: true`.
4. **Unauthenticated PII Read**: Anonymous client runs `list` or `get` on `/clients` or `/appointments`.
5. **Client Timestamp Forgery**: Creating a `transaction` with `createdAt` different from `request.time`.
6. **ID Poisoning**: Writing `/services/{1.5KB_string}` or invalid characters (`../bad`).
7. **LGPD Bypass**: Public booking submits `/appointments/{id}` with `lgpdConsent: false`.
8. **Double-Booking Overwrite**: Public user tries to overwrite an already `confirmed` `/publicSlots/{slotId}`.
9. **Barber Commission Tampering**: Non-admin barber updates `barbers/{id}/private/info` `commissionRate` to `99`.
10. **Settings Hijack**: Non-admin barber updates `/settings/public` or `/settings/integrations`.
11. **Token Terminal Reversal**: Unauthenticated user updates a `cancelled` `appointmentTokens/{tokenId}` back to `confirmed`.
12. **Blanket Transaction Delete**: Barber attempts to delete `/transactions/{id}` or `/cashClosings/{id}`.
