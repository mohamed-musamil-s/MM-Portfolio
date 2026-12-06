# Authentication and Security

The studio has a single admin. Its details live in the database, not in the environment or source code (since 2026-12-04; before that they were the `ADMIN_EMAIL` and `ADMIN_ACCESS_CODE` variables).

## Admin user (database)

Collection `admin_users`, one document for the single admin:

```ts
{
  email: string,          // trimmed and lowercased; unique index
  codeHash: string,       // scrypt hash of the access code, never the code itself
  codeBoxes: number|null, // digit count when the code is 4–8 digits (login page boxes), else null
  createdAt: Date,
  updatedAt: Date,
}
```

- **Access code:** a static code (not an expiring OTP), stored only as `scrypt$<N>$<r>$<p>$<salt>$<hash>` (Node `crypto.scrypt`, N 16384, r 8, p 1, 16-byte random salt, 64-byte key, base64). The parameters travel with the hash, so they can be raised later without breaking stored codes. A leaked database doesn't reveal the code.
- **Setting the admin:** `npm run admin:set` (development database) or `npm run admin:set:prod` (production). The script asks for the email and the code (the code is typed hidden), hashes it and replaces the stored admin. Nothing is printed back. It runs on the developer's machine only; there is no endpoint that changes the admin.
- **No admin stored:** every login fails with the normal "invalid credentials" answer, and the server logs a warning that names the script.
- **Code boxes:** the login page shows one box per digit from `codeBoxes`; any other code format gets a single masked field.

## Login (two steps, since 2026-11-23)

The screen is specified in [screens/STUDIO_LOGIN_BUSINESS.md](screens/STUDIO_LOGIN_BUSINESS.md).

### Step 1: `POST /api/auth/initiate-login` with `{ "email": "..." }`

1. Origin check (403), then zod validation: a well-formed email of at most 254 characters (400).
2. Lockout check (429 with `Retry-After`), so a locked-out admin learns it before typing the code.
3. Issues `mm_login_challenge`: an HS256 JWT (audience `mm-portfolio:login-challenge`, 10 minutes) holding only the **SHA-256 of the lowercased email**. Cookie: `HttpOnly`, `Secure` (except `next dev`), `SameSite=Strict`, `Path=/api/auth`.
4. Answers **200 for every well-formed email**. Whether the email is the admin's is never revealed at this step (no account enumeration).

### Step 2: `POST /api/auth/login` with `{ "email": "...", "accessCode": "..." }`

1. **Origin check.** If the request has an `Origin` header that doesn't match the host, it gets a 403.
2. **Input validation** (shared zod schema, `src/lib/shared/auth/login-input.ts`): email as above, code 4–64 characters. Otherwise 400.
3. **Challenge check.** The challenge cookie must be valid, unexpired and for this same email; otherwise 400 `challenge_expired` (not counted as a failed attempt). The code endpoint can't be used without step 1.
4. **Lockout check.** If the IP or the global counter is locked, it gets a 429 with `Retry-After`.
5. **Credential check** (`auth/credentials.ts`):
   - The email is trimmed and lowercased and looked up in `admin_users`.
   - The submitted code is hashed with the stored salt and parameters and compared with `crypto.timingSafeEqual`.
   - An unknown email is checked against a dummy hash, so a wrong email takes as long as a wrong code.
6. **On failure:** the failure is recorded and the response is 401 `invalid_credentials`. The message doesn't say which field was wrong.
7. **On success:** the failure counters and the challenge cookie are cleared, a session is created, and the response is 200 `{ ok: true, data: { redirectTo } }`.

The client then navigates to the validated `?next=` path, or `/studio/dashboard` if there isn't one. `safeStudioRedirect` only accepts `/studio/...` paths, which prevents open redirects.

## Brute-force protection

A 4-digit code has only 10,000 possible values, so failed attempts are counted in MongoDB (`auth_attempts`). The counts survive restarts and are shared across instances.

| Scope  | Limit                 | Lock   |
| ------ | --------------------- | ------ |
| Per IP | 5 failures in 15 min  | 15 min |
| Global | 20 failures in 15 min | 15 min |

The global limit stops distributed guessing, but it also means an attacker can lock the admin out for 15 minutes. A successful login clears both counters.

The client IP comes from `x-forwarded-for`. That header is only trustworthy behind a proxy that sets it (Vercel, a load balancer). Without one, a client can spoof it, and only the global limit still applies.

The login screen shows one input box per digit for a 4–8 digit numeric code, so the code's length is visible. The lockout above is what protects the code; the length alone doesn't help an attacker past it.

**Recommendation:** use a longer access code in production. The limits above make 4 digits workable, but not strong.

## Sessions

Sessions are stored in the MongoDB `sessions` collection:

```ts
{
  tokenHash: string,  // SHA-256 of the session id; the raw id only lives in the cookie
  email: string,
  createdAt: Date,
  expiresAt: Date,    // TTL index, MongoDB deletes the row after this
  ip: string,
  userAgent: string,
}
```

- **Session id:** 32 random bytes, base64url-encoded.
- **Cookie:** `mm_session` holds an HS256 JWT signed with `SESSION_SECRET`.
  - Claims: `sid`, `iss=mm-portfolio`, `aud=mm-portfolio:studio`, `iat`, `exp`.
- **Lifetime:** 12 hours, absolute. Sessions don't slide.
- **Cookie flags:**
  - `HttpOnly`
  - `SameSite=Strict`
  - `Path=/`
  - `Expires` matches the session
  - `Secure` everywhere except `next dev`, which runs over plain http
- **Logout** (`POST /api/auth/logout`) deletes the database row and clears the cookie. Because the database row is removed, the cookie can't be reused even though its signature is still valid.

The database stores only a hash of the session id. If the database leaks, its rows can't be turned into working cookies.

## Route protection (two layers)

1. **Proxy** (`src/proxy.ts`) is the optimistic check.
   - Every `/studio/**` path except `/studio/login` needs a cookie whose JWT signature and expiry check out.
   - Without one, the request gets a **302** to `/studio/login?next=<path>`, and any bad cookie is deleted.
   - This check doesn't touch the database, so it's cheap.
2. **Server guard** (`requireSession()` in `auth/guard.ts`) is the authoritative check.
   - Every protected page calls it.
   - It verifies the JWT and looks up a live row in MongoDB, so revoked or expired sessions are rejected.
   - The check runs in each page, not in the layout, because layouts don't re-render on client-side navigation.

`getCurrentSession()` is wrapped in React `cache()`, so several callers in one request share one database lookup.

## API security

Every route handler is wrapped (`src/lib/server/http/with-api.ts`), so the rules below can't be forgotten per route.

| Layer          | Where                                                      | Rule                                                                                                                                                                                                                                                                                                                                                                                                               |
| -------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| CORS gate      | `src/proxy.ts` + `http/origin.ts`, every `/api/**` request | Same-origin calls pass. Cross-origin **preflights** (OPTIONS) and **writes** (POST/PUT/PATCH/DELETE) get **403** before any route code runs. Cross-origin reads get no CORS headers, so browsers block them. Origins listed in `CORS_ALLOWED_ORIGINS` may read public GET endpoints only (no cookies, no writes). Cross-origin is detected from `Origin`, or `Sec-Fetch-Site: cross-site` when `Origin` is absent. |
| Write checks   | `withApi`, every write                                     | Same origin again (403), JSON only: `content-type: application/json` (**415**), body at most 256 KB (**413**).                                                                                                                                                                                                                                                                                                     |
| Authentication | `withStudioApi`, every `/api/studio/**` handler            | A valid session, checked against MongoDB (**401** otherwise). The handler receives the session (e.g. to record `updatedBy`).                                                                                                                                                                                                                                                                                       |
| Authorization  | single admin                                               | Any valid session is the admin; there are no other roles. Public endpoints (`/api/status`, `/api/health`, the two login steps) expose nothing private.                                                                                                                                                                                                                                                             |
| Validation     | each handler                                               | Every body is parsed with a zod schema (**400** `invalid_input`); screen content is validated against the screen's schema (**400** `invalid_content` with `issues`).                                                                                                                                                                                                                                               |
| Errors         | `responses.ts`                                             | One envelope: `{ ok: true, data }` or `{ ok: false, error: { code, message, …details } }`. Thrown errors become a logged **500** `internal_error` with a `requestId` and no internals.                                                                                                                                                                                                                             |
| Caching        | `withApi`                                                  | Every API response is `Cache-Control: no-store` unless the handler sets its own.                                                                                                                                                                                                                                                                                                                                   |

API endpoints:

| Endpoint                                                | Access                                                                                           |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `GET /api/health`, `GET /api/status`                    | Public, read-only                                                                                |
| `GET /api/download/:file`                               | Public, read-only, rate limited, no cross-site embedding ([DOWNLOADS.md](features/DOWNLOADS.md)) |
| `POST /api/auth/initiate-login`, `POST /api/auth/login` | Public, same-origin, rate limited                                                                |
| `POST /api/auth/logout`                                 | Same-origin                                                                                      |
| `GET`/`PUT /api/studio/screens/:slug`                   | Admin session; PUT same-origin JSON                                                              |
| `GET`/`PUT /api/studio/settings/maintenance`            | Admin session; PUT same-origin JSON                                                              |

## Other hardening

- Security headers on every response (`next.config.ts`):
  - `X-Frame-Options: DENY` and CSP `frame-ancestors 'none'` (`/preview/*`: `SAMEORIGIN` / `'self'`, for Content Forge's preview frame)
  - `/api/download/*`: CSP `default-src 'none'; sandbox; frame-ancestors 'none'`, so a served file can't run anything
  - CSP `base-uri 'self'; form-action 'self'; object-src 'none'`
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains` (ignored by browsers on plain-http localhost)
  - `Cross-Origin-Opener-Policy: same-origin`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy`
  - `X-DNS-Prefetch-Control: off`
- The `X-Powered-By` header is turned off.
- Studio pages send `robots: noindex, nofollow`.
- 500 responses never include internals. They carry a `requestId` that matches the server log entry.
- The logger redacts `accessCode`, `password`, `token`, cookies, authorization headers and `MONGODB_URI`.

## Status codes used by the auth API

| Status | Meaning                                                               |
| ------ | --------------------------------------------------------------------- |
| 200    | login or logout succeeded                                             |
| 302    | proxy and guard redirects                                             |
| 400    | invalid input, or `challenge_expired` (step 2 without a valid step 1) |
| 401    | invalid credentials                                                   |
| 403    | cross-origin request                                                  |
| 413    | body larger than 256 KB                                               |
| 415    | write without a JSON body                                             |
| 429    | locked out                                                            |
| 500    | server or database failure                                            |
