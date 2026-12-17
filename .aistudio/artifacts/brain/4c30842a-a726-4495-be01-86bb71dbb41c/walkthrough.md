# Security Summary

- **Doctor Ownership & Isolation:** Fixed a gap where a logged-in doctor could pass another doctor's ID to `/api/doctor/profile-status` or inherit the first doctor's records when no profile row was linked. Every doctor route now strictly verifies `doc.userId === user.id` and rejects mismatched requests with `403`.
- **Video Room Access Control:** Added participant authorization checks to `DELETE /api/rtc/:consultationId/session` so only the patient, assigned doctor, or admin can emit a leave signal for a consultation room.
- **OTP & Session Hardening:** Added a 5-attempt brute-force lockout (`429`) to `/api/auth/reset-password`, attached auth rate limiting to `/api/auth/staff-claim` and `/api/auth/demo-patient`, invalidated active sessions upon password reset or password change, and cleared `facilityBookings` on account deletion.
- **API Headers, CORS & Android Packaging Readiness:** Disabled `x-powered-by`, added `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy` headers, enforced an explicit CORS allowlist covering Capacitor/local Android origins while blocking untrusted origins, and added `VITE_API_BASE_URL` support in `src/services/api.ts`.
- **Upload & Dependency Hygiene:** Added client-side SVG rejection alongside existing server-side MIME/size validation on avatar, booking, consultation, and AI document uploads; dependency audit (`bun audit` across 261 packages) reported 0 vulnerabilities.

## PoC Verification

All security and end-to-end checks were verified against the running Express server at `http://localhost:3000` (with `data/medicare-db.json` backed up and restored cleanly after execution):

1. **Cross-Doctor Profile Overwrite Prevention:** Sending `PATCH /api/doctor/profile-status` with `{ doctorId: "doc-2", status: "Offline" }` while authenticated as `doc-1` returned **HTTP `403`**. Updating own status (`{ status: "Busy" }`) returned **HTTP `200`**.
2. **Unlinked Doctor Data Isolation:** Promoting a standard user to `"doctor"` without a matching `Doctor` profile returned an empty scoped `bootstrap` (`appointments: []`, `doctorProfile: undefined`) and rejected `PATCH /api/doctor/profile-status` targeting `doc-1` with **HTTP `403`**.
3. **Unauthorized WebRTC Session Leave:** Sending `DELETE /api/rtc/cons-101/session` from an unrelated authenticated patient account returned **HTTP `403`**.
4. **Reset-Password OTP Brute-Force Lockout & Session Revocation:** Five wrong OTP guesses returned `400`, the 6th guess returned **HTTP `429`**, and after completing a valid reset, the user's previous Bearer token returned **HTTP `401`** on `/api/auth/me`.
5. **CORS Origin Allowlist:** `OPTIONS /api/health` with `Origin: capacitor://localhost` returned **HTTP `204`** with `Access-Control-Allow-Origin: capacitor://localhost`; `Origin: https://evil-attacker.example` returned **HTTP `403`** with no allow-origin header.
6. **Build, TypeScript & End-to-End Patient/AI Verification:** `npm run lint` (`tsc --noEmit`) and `vite build` passed with 0 errors; patient registration (with SVG avatar rejected `400`), OTP verification, appointment booking, chat, health metric BMI calculation, facility queue booking, prescription-gated pharmacy checkout, family consent gate (`403` without consent), account deletion, and live `POST /api/ai/chat` Gemini Smart AI (`200`) all passed.
