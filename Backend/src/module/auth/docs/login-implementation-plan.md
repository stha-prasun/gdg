# Login Implementation Plan

## 1. Scope

This plan covers session-based authentication for the backend:

- `POST /api/v1/auth/login`
- `POST /api/v1/auth/logout`
- `GET /api/v1/auth/me`

Users are created through the `UserFactory` (for example by the seed script or a future admin endpoint). Public registration, password reset, email verification, and multi-device "logout everywhere" are out of scope.

No frontend code is part of this plan. The backend only exposes the API, Swagger documentation, and configurable CORS origins.

## 2. Current State

- `AuthModule`, `AuthController`, and `AuthService` are generated Nest scaffolding.
- `CreateAuthDto`, `UpdateAuthDto`, and `AuthEntity` are empty placeholders.
- Prisma already supports authentication:

```prisma
model User {
  id           String   @id @default(uuid())
  email        String   @unique
  passwordHash String   @map("password_hash")
  role         UserRole @default(ADMIN)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  @@map("users")
}
```

- PostgreSQL runs on `localhost:5433`.
- Redis runs on `localhost:6380`.
- `prisma/seed.ts` creates an admin user with bcrypt and a 12-character minimum password.
- `app.module.ts` currently imports `./auth/auth.module`, but the module is located at `./module/auth/api/auth.module`. This must be fixed first.
- `src/common` exists but is empty.
- Missing dependencies: `@nestjs/config`, `@nestjs/swagger`, `swagger-ui-express`, `@nestjs/throttler`, `class-validator`, `class-transformer`, `cookie-parser`, and a Redis client.

## 3. Architecture Decisions

| Concern | Decision |
| --- | --- |
| API versioning | URI versioning: `/api/v1/...` |
| Session storage | Opaque session ID stored in Redis |
| Transport | httpOnly cookie containing the opaque session ID |
| Redis usage | Global `RedisModule` next to `PrismaModule` |
| CSRF | Double-submit token with `X-CSRF-Token` header |
| User creation | `UserFactory` builds a domain entity and hashes the password |
| Password hashing | bcrypt via a `PasswordHasher` interface |
| Password maximum | 72 UTF-8 bytes, enforced explicitly |
| Session lifetime | Idle TTL + absolute 30-day maximum |
| Rate limiting | One standard Redis-backed limiter on login |
| Persistence | Repository pattern over Prisma |
| Session access | Repository pattern over Redis |
| Shared utilities | Global `CommonModule` + barrel exports |

### Request flow

```text
Client
  -> API middleware (cookies, CORS, validation)
    -> AuthController
      -> AuthService
        -> UserRepository (Prisma)
        -> PasswordHasher (bcrypt)
        -> SessionRepository (Redis)
```

`AuthService` orchestrates the flow. It must not call Prisma or Redis directly.

## 4. API Versioning

Enable URI versioning in `main.ts`:

```ts
app.setGlobalPrefix('api');
app.enableVersioning({
  type: VersioningType.URI,
  defaultVersion: '1',
});
```

Controller:

```ts
@Controller({
  path: 'auth',
  version: '1',
})
export class AuthController {}
```

Resulting routes:

```text
POST /api/v1/auth/login
POST /api/v1/auth/logout
GET  /api/v1/auth/me
```

Swagger UI is served at:

```text
/api/docs
```

Use environment variables:

```env
API_PREFIX=api
API_DEFAULT_VERSION=1
SWAGGER_ENABLED=true
SWAGGER_PATH=api/docs
```

## 5. Target File Structure

```text
src/module/redis/
  redis.module.ts
  redis.service.ts

src/common/
  common.module.ts
  index.ts
  hashing/
    password-hasher.interface.ts
    bcrypt-password-hasher.ts
    password-policy.ts
  session/
    session.entity.ts
    session-repository.interface.ts
    redis-session.repository.ts
    session.constants.ts
  guards/
    session-auth.guard.ts
    csrf.guard.ts
  decorators/
    current-user.decorator.ts
    normalize.decorators.ts
  normalizers/
    string.normalizers.ts
  validators/
    max-byte-length.validator.ts
  rate-limit/
    redis-throttler.storage.ts

src/module/auth/api/
  auth.module.ts
  auth.controller.ts
  auth.service.ts
  constants/
    auth.constants.ts
  dto/
    login.dto.ts
    create-user.dto.ts
    auth-response.dto.ts
  entities/
    user.entity.ts
  factory/
    user.factory.ts
  interface/
    user-repository.interface.ts
  repository/
    prisma-user.repository.ts
```

Notes:

- Session infrastructure lives in `CommonModule` because the global session guard must inject `SESSION_REPOSITORY`. A global module cannot inject providers scoped only inside `AuthModule`.
- Auth-specific code stays in `AuthModule`: controller, service, user entity, user repository, user factory, and login DTOs.
- Existing generated files `create-auth.dto.ts` and `update-auth.dto.ts` are replaced by `create-user.dto.ts` and `login.dto.ts`.

## 6. Common Module and Shared Utilities

`CommonModule` is decorated with `@Global()` and exports its providers. `AppModule` imports it once; other modules do not import it.

```ts
@Global()
@Module({
  providers: [
    BcryptPasswordHasher,
    {
      provide: PASSWORD_HASHER,
      useClass: BcryptPasswordHasher,
    },
    RedisSessionRepository,
    {
      provide: SESSION_REPOSITORY,
      useClass: RedisSessionRepository,
    },
    SessionAuthGuard,
    CsrfGuard,
  ],
  exports: [
    PASSWORD_HASHER,
    SESSION_REPOSITORY,
    SessionAuthGuard,
    CsrfGuard,
  ],
})
export class CommonModule {}
```

The `src/common/index.ts` barrel enables concise imports:

```ts
import { NormalizeEmail, MaxByteLength, IsEmail } from '../../common';
```

### Normalizers

`normalizers/string.normalizers.ts`:

```ts
export function trimString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : value as string;
}

export function normalizeEmail(value: unknown): string {
  return trimString(value).toLowerCase();
}
```

`decorators/normalize.decorators.ts`:

```ts
export function Trim() {
  return Transform(({ value }) => trimString(value));
}

export function NormalizeEmail() {
  return Transform(({ value }) => normalizeEmail(value));
}
```

Do not trim passwords. Do not apply `NormalizeEmail()` to passwords.

### Validators

`validators/max-byte-length.validator.ts` enforces bcrypt's byte limit, not a character limit:

```ts
@ValidatorConstraint({ name: 'maxByteLength' })
export class MaxByteLengthConstraint implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments): boolean {
    return (
      typeof value === 'string' &&
      Buffer.byteLength(value, 'utf8') <= args.constraints[0]
    );
  }

  defaultMessage(args: ValidationArguments): string {
    return `$property must be at most ${args.constraints[0]} bytes`;
  }
}

export function MaxByteLength(maxBytes: number) {
  return Validate(MaxByteLengthConstraint, [maxBytes]);
}
```

Use class-validator's standard `@IsEmail()` for email format validation. It checks the `@` structure and related rules.

## 7. Password Handling

Add shared policy in common:

```ts
// src/common/hashing/password-policy.ts
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_BYTES = 72;
```

`PASSWORD_MAX_BYTES` exists because bcrypt silently truncates input after 72 bytes. The limit must be tested in bytes, not characters, because multibyte characters consume multiple bytes.

### Login DTO

Login validates only:

- non-empty string
- maximum 72 bytes

It does **not** enforce the 12-character minimum. A short password must still reach the generic `Invalid credentials` path instead of returning a validation error that reveals the password policy.

```ts
export class LoginDto {
  @NormalizeEmail()
  @IsEmail()
  email: string;

  @IsString()
  @IsNotEmpty()
  @MaxByteLength(PASSWORD_MAX_BYTES)
  password: string;
}
```

### Create-user DTO

User creation owns the full policy:

```ts
export class CreateUserDto {
  @NormalizeEmail()
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxByteLength(PASSWORD_MAX_BYTES)
  password: string;

  @IsEnum(UserRole)
  role: UserRole;
}
```

### Factory enforcement

`UserFactory` calls `assertPasswordPolicy(password)` so the policy is enforced even outside HTTP DTOs:

```ts
export function assertPasswordPolicy(password: string): void {
  if (password.length < PASSWORD_MIN_LENGTH) {
    throw new BadRequestException(
      `Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
    );
  }

  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
    throw new BadRequestException(
      `Password must be at most ${PASSWORD_MAX_BYTES} bytes`,
    );
  }
}
```

The seed script uses the same byte limit and the configured bcrypt rounds.

If long passphrases are needed later, switch to a pre-hash scheme across the factory, seed, and login. For now, the explicit 72-byte cap is safer and compatible with existing bcrypt hashes.

## 8. Entities and Interfaces

### User entity

`entities/user.entity.ts`

```ts
export class UserEntity {
  constructor(
    public readonly id: string,
    public readonly email: string,
    public readonly passwordHash: string,
    public readonly role: UserRole,
    public readonly createdAt: Date,
    public readonly updatedAt: Date,
  ) {}

  toPublic() {
    return {
      id: this.id,
      email: this.email,
      role: this.role,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}
```

Never return `passwordHash` from a controller.

### Session entity

`session/session.entity.ts`

```ts
export class SessionEntity {
  constructor(
    public readonly userId: string,
    public readonly csrfToken: string,
    public readonly createdAt: string,
    public lastSeenAt: string,
    public readonly absoluteExpiresAt: string,
    public readonly ip?: string,
    public readonly userAgent?: string,
  ) {}
}
```

### User repository

`interface/user-repository.interface.ts`

```ts
export interface UserRepository {
  findByEmail(email: string): Promise<UserEntity | null>;
  findById(id: string): Promise<UserEntity | null>;
  create(user: UserEntity): Promise<UserEntity>;
}
```

### Session repository

`session/session-repository.interface.ts`

```ts
export interface SessionRepository {
  create(
    token: string,
    session: SessionEntity,
    ttlSeconds: number,
  ): Promise<void>;

  find(token: string): Promise<SessionEntity | null>;

  touch(token: string, ttlSeconds: number): Promise<void>;

  destroy(token: string): Promise<void>;
}
```

### Password hasher

`hashing/password-hasher.interface.ts`

```ts
export interface PasswordHasher {
  hash(plainPassword: string): Promise<string>;
  compare(plainPassword: string, passwordHash: string): Promise<boolean>;
  compareDummy(plainPassword: string): Promise<boolean>;
}
```

## 9. Repositories and Hashing

### PrismaUserRepository

`repository/prisma-user.repository.ts`

- Implements `UserRepository`.
- Maps Prisma `User` records to `UserEntity`.
- `findByEmail` uses the normalized email.
- `create` persists the factory-produced entity.

### RedisSessionRepository

`session/redis-session.repository.ts`

- Implements `SessionRepository` using the global `RedisService`.
- Hashes the raw session token with SHA-256 before building the Redis key.
- Key format: `auth:session:<sha256(token)>`.
- Stores the session as JSON.
- Applies TTL on create and touch.
- `destroy` deletes the key.
- Never logs the raw token.

### BcryptPasswordHasher

`hashing/bcrypt-password-hasher.ts`

- Implements `PasswordHasher`.
- Uses bcrypt with a configurable round count, defaulting to 12.
- Generates a dummy hash during `onModuleInit` using the **same** configured round count.
- `compareDummy` performs a real bcrypt comparison and always returns `false` after the comparison.

The dummy hash must not be hard-coded. A hard-coded hash with a different bcrypt cost produces a measurable timing difference and defeats the purpose of the dummy comparison.

## 10. Redis Module

`src/module/redis/redis.service.ts`

- Creates an `ioredis` client from `REDIS_URL`.
- Connects on module init.
- Disconnects on module destroy.
- Provides typed wrappers for `get`, `set`, `del`, `expire`, `incr`, and `ping`.
- Throws on startup when `REDIS_URL` is missing.

`src/module/redis/redis.module.ts`

- Marked `@Global()` so any module can inject `RedisService`.
- Mirrors the existing `PrismaModule` pattern.

## 11. UserFactory

```ts
export interface CreateUserInput {
  email: string;
  password: string;
  role: UserRole;
}
```

Factory responsibilities:

1. Normalize email through the shared `normalizeEmail` helper.
2. Enforce password policy with `assertPasswordPolicy`.
3. Hash the password through `PasswordHasher`.
4. Generate the user ID with `crypto.randomUUID()`.
5. Return a complete `UserEntity`.
6. Require an explicit role. Do not default to `ADMIN`.
7. Never touch the database.

The factory must reject invalid input itself, not rely only on DTO validation. The seed script passes `UserRole.ADMIN` explicitly.

Future callers that create users must be authorized separately. Defaulting to `ADMIN` is a privilege-escalation risk.

## 12. Session Lifetime and Cleanup

Store:

```ts
{
  userId: string;
  csrfToken: string;
  createdAt: string;
  lastSeenAt: string;
  absoluteExpiresAt: string;
  ip?: string;
  userAgent?: string;
}
```

Configuration:

```env
SESSION_IDLE_TTL_SECONDS=604800       # 7 days
SESSION_ABSOLUTE_TTL_SECONDS=2592000  # 30 days
```

Redis TTL on create and touch:

```text
min(idle TTL, time remaining until absoluteExpiresAt)
```

This guarantees that a session cannot live beyond 30 days even if it is used continuously.

`SessionAuthGuard` must:

1. Load the session.
2. Reject with `401` when `now >= absoluteExpiresAt`.
3. Delete the expired Redis key.
4. Refresh the idle TTL only when the absolute lifetime has not been reached.

Because the Redis TTL is capped at the absolute remaining lifetime, Redis automatically removes stale session keys after 30 days. No separate cleanup job is required for correctness.

## 13. Authentication Service

### `login(dto, context)`

1. Normalize email.
2. Find the user by email.
3. If the user does not exist, call `compareDummy(password)` and then throw `UnauthorizedException('Invalid credentials')`.
4. Compare the submitted password with the stored hash.
5. If invalid, throw the same generic error.
6. Generate a session token:
   ```ts
   const sessionToken = crypto.randomBytes(32).toString('base64url');
   ```
7. Generate a CSRF token:
   ```ts
   const csrfToken = crypto.randomBytes(32).toString('base64url');
   ```
8. Build a `SessionEntity` with `userId`, `csrfToken`, timestamps, absolute expiry, IP, and user agent.
9. Persist the session with the configured idle TTL, capped by the absolute lifetime.
10. Set the httpOnly session cookie.
11. Return the public user and CSRF token.

### `logout()`

1. Read the session token from the request.
2. Delete the Redis session.
3. Clear the cookie with the same cookie options.
4. Return `204 No Content`.

### `me(userId)`

1. Load the user from the database by ID.
2. If the user no longer exists, delete the session and return `401`.
3. Return the public user and the session CSRF token.

## 14. Guards and Decorators

### SessionAuthGuard

`guards/session-auth.guard.ts`

- Reads the session cookie.
- Rejects with `401` when the cookie is missing.
- Hashes and looks up the Redis session.
- Rejects with `401` when the session is missing, expired, or older than the absolute maximum.
- Attaches `request.auth = { sessionToken, session }`.
- Refreshes the session idle TTL on authenticated requests.

### CsrfGuard

`guards/csrf.guard.ts`

- Reads `X-CSRF-Token`.
- Compares it with the CSRF token stored in the session.
- Uses a timing-safe comparison.
- Applied to `POST /api/v1/auth/logout` and future state-changing endpoints.

### CurrentUser

`decorators/current-user.decorator.ts`

- Param decorator that returns the authenticated user ID or safe user object from the request.

## 15. Rate Limiting

Use the standard Nest throttler with Redis storage. Do not build separate per-IP or per-email limiter implementations.

- Install `@nestjs/throttler`.
- Implement `RedisThrottlerStorage` in `src/common/rate-limit/redis-throttler.storage.ts` using the existing `RedisService`.
- Configure `ThrottlerModule.forRootAsync` with `RedisThrottlerStorage`. Do not use the in-memory default.
- Apply the standard `ThrottlerGuard` to `POST /api/v1/auth/login`.
- Use one login rate limit bucket for v1.
- Rate limiting runs in the guard before the controller and before bcrypt, so excessive attempts do not consume bcrypt CPU.
- Return `429` with `Retry-After`.
- If Redis is unavailable, fail closed because login already depends on Redis for session creation.

Configuration:

```env
LOGIN_RATE_LIMIT=10
LOGIN_RATE_TTL_SECONDS=60
```

A single Redis-backed limiter is enough for v1. Additional per-account or per-IP strategies can be added later if needed.

## 16. API Contract

### Login

```http
POST /api/v1/auth/login
Content-Type: application/json

{
  "email": "admin@example.com",
  "password": "Gdg-Admin-S3ed-2026!\""
}
```

```http
HTTP/1.1 200 OK
Set-Cookie: gdg_session=<opaque>; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800
Content-Type: application/json

{
  "user": {
    "id": "uuid",
    "email": "admin@example.com",
    "role": "ADMIN",
    "createdAt": "2026-12-03T00:00:00.000Z",
    "updatedAt": "2026-12-03T00:00:00.000Z"
  },
  "csrfToken": "<opaque-csrf-token>"
}
```

Invalid credentials always return:

```http
HTTP/1.1 401 Unauthorized
{ "message": "Invalid credentials" }
```

Validation and rate limit responses:

- Invalid email format: `400`.
- Empty password: `400`.
- Password over 72 bytes: `400`.
- Short password: processed normally and returns `401` if wrong.
- Too many attempts: `429`.

### Current user

```http
GET /api/v1/auth/me
Cookie: gdg_session=<opaque>
```

```http
HTTP/1.1 200 OK

{
  "user": { "...": "..." },
  "csrfToken": "<opaque-csrf-token>"
}
```

### Logout

```http
POST /api/v1/auth/logout
Cookie: gdg_session=<opaque>
X-CSRF-Token: <opaque-csrf-token>
```

```http
HTTP/1.1 204 No Content
Set-Cookie: gdg_session=; HttpOnly; Path=/; Max-Age=0
```

## 17. Redis Session Model

Key:

```text
auth:session:<sha256(rawSessionToken)>
```

Value:

```json
{
  "userId": "uuid",
  "csrfToken": "opaque",
  "createdAt": "2026-12-03T00:00:00.000Z",
  "lastSeenAt": "2026-12-03T00:00:00.000Z",
  "absoluteExpiresAt": "2027-01-02T00:00:00.000Z",
  "ip": "127.0.0.1",
  "userAgent": "Mozilla/5.0 ..."
}
```

TTL:

- Idle TTL: 7 days by default.
- Absolute maximum: 30 days.
- Redis TTL is always capped at the remaining absolute lifetime.
- Sliding expiration refreshes only the idle portion.

Security:

- The raw session token is never stored as a Redis key.
- Only the SHA-256 hash of the session token is used in the key.
- The CSRF token is stored in the session so `/api/v1/auth/me` can reissue it after a page reload.
- A Redis outage fails closed: login returns `503`, protected routes reject the request.

## 18. Security Requirements

- Generic `Invalid credentials` response for unknown emails and wrong passwords.
- Dummy bcrypt comparison for unknown emails, using the configured cost and a startup-generated hash.
- Fresh session token on every login.
- Cookie attributes:
  - `httpOnly: true`
  - `secure: true` in production
  - `sameSite: 'lax'` in development
  - `sameSite: 'none'` + HTTPS when frontend and API are on different sites
  - `path: '/'`
  - `maxAge` matching the idle TTL
- CSRF protection through a custom `X-CSRF-Token` header.
- CORS must allow the configured frontend origins with `credentials: true`.
- Never log passwords, session tokens, or CSRF tokens.
- Passwords remain bcrypt-hashed with at least 12 rounds.
- Sessions never exceed the 30-day absolute lifetime.

## 19. Swagger

Install:

```bash
npm install @nestjs/swagger swagger-ui-express
```

Configure in `main.ts`:

- `SWAGGER_ENABLED` toggle.
- `SWAGGER_PATH`, default `api/docs`.
- `DocumentBuilder`
  - title/version
  - `.addCookieAuth(SESSION_COOKIE_NAME)`

Document:

- `POST /api/v1/auth/login`
  - `@ApiOperation`
  - `@ApiBody({ type: LoginDto })`
  - `@ApiOkResponse({ type: AuthResponseDto })`
  - `@ApiUnauthorizedResponse`
  - `@ApiTooManyRequestsResponse`
- `GET /api/v1/auth/me`
  - `@ApiCookieAuth()`
  - `@ApiOkResponse({ type: AuthResponseDto })`
  - `@ApiUnauthorizedResponse`
- `POST /api/v1/auth/logout`
  - `@ApiCookieAuth()`
  - `@ApiHeader({ name: CSRF_HEADER_NAME, required: true })`
  - `@ApiNoContentResponse`
  - `@ApiUnauthorizedResponse`
  - `@ApiForbiddenResponse`

DTO fields use `@ApiProperty` / `@ApiPropertyOptional`.

## 20. Configuration and CORS

Add to `.env` and `.env.example`:

```env
FRONTEND_URLS=http://localhost:5173,https://your-frontend.example.com

API_PREFIX=api
API_DEFAULT_VERSION=1
SWAGGER_ENABLED=true
SWAGGER_PATH=api/docs

SESSION_IDLE_TTL_SECONDS=604800
SESSION_ABSOLUTE_TTL_SECONDS=2592000
SESSION_COOKIE_NAME=gdg_session
SESSION_COOKIE_SECURE=false
SESSION_COOKIE_SAME_SITE=lax

BCRYPT_ROUNDS=12

LOGIN_RATE_LIMIT=10
LOGIN_RATE_TTL_SECONDS=60
```

`main.ts` parses `FRONTEND_URLS` as a comma-separated list and configures:

- `credentials: true`
- allowed origins from the env list
- allowed headers including `Content-Type` and `X-CSRF-Token`
- standard methods

No frontend code is included.

Cookie note: if the frontend and API are deployed on different sites, use `SESSION_COOKIE_SAME_SITE=none` and `SESSION_COOKIE_SECURE=true` over HTTPS.

## 21. Module Wiring

`AuthModule` providers:

```ts
providers: [
  AuthService,
  UserFactory,
  {
    provide: USER_REPOSITORY,
    useClass: PrismaUserRepository,
  },
]
```

`AppModule` imports:

```ts
imports: [
  ConfigModule.forRoot({ isGlobal: true }),
  PrismaModule,
  RedisModule,
  CommonModule,
  ThrottlerModule.forRootAsync(/* Redis-backed config */),
  AuthModule,
]
```

`AuthController`:

```ts
@ApiTags('auth')
@Controller({
  path: 'auth',
  version: '1',
})
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  login(@Body() dto: LoginDto) {}

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(SessionAuthGuard, CsrfGuard)
  logout() {}

  @Get('me')
  @UseGuards(SessionAuthGuard)
  me() {}
}
```

## 22. Implementation Order

1. Fix the `AuthModule` import path in `app.module.ts`.
2. Install dependencies:
   ```bash
   npm install @nestjs/config @nestjs/swagger swagger-ui-express @nestjs/throttler class-validator class-transformer cookie-parser ioredis
   npm install -D @types/cookie-parser
   ```
3. Add `ConfigModule`, `RedisModule`, `CommonModule`, `ThrottlerModule`, Swagger, cookie parser, validation pipe, CORS, and URI versioning.
4. Build common utilities:
   - password policy + bcrypt hasher + dummy hash
   - session entity/repository/constants
   - normalizers/validators/decorators
   - Redis throttler storage
   - guards + decorator
5. Build auth:
   - DTOs
   - `UserEntity`
   - `UserFactory`
   - `PrismaUserRepository`
   - `AuthService`
   - `AuthController`
6. Align seed validation with the password policy.
7. Update unit/e2e tests.
8. Run `npm run lint`, `npm run test`, `npm run build`.

## 23. Testing Plan

### Unit tests

- Password validator:
  - 72 ASCII bytes accepted.
  - 73 ASCII bytes rejected.
  - Multibyte string rejected when UTF-8 bytes exceed 72.
- Login DTO:
  - short password is not rejected by validation.
  - empty password rejected.
  - over-72-byte password rejected.
- `UserFactory`:
  - enforces 12-character minimum.
  - enforces 72-byte maximum.
  - requires explicit role.
  - normalizes email and hashes password.
- `AuthService`:
  - unknown email calls `compareDummy`.
  - wrong password returns generic `401`.
  - successful login creates a session with idle and absolute expiry.
- Session guard:
  - expired idle session rejected.
  - session past `absoluteExpiresAt` rejected even when recently active.
  - expired Redis key is deleted.
- Rate limiting:
  - login limiter returns `429`.
  - bcrypt is not called after the limit is exceeded.

### Integration / e2e

With PostgreSQL and Redis running through `docker/docker-compose.yml`:

1. Login with seeded admin credentials at `/api/v1/auth/login`.
2. Confirm `Set-Cookie` is present.
3. Call `/api/v1/auth/me` with the cookie.
4. Confirm the Redis key exists.
5. Logout with the CSRF header.
6. Confirm the Redis key is removed and the cookie is cleared.
7. Confirm Swagger is available at `/api/docs` when enabled.

### Verification commands

```bash
npm run lint
npm run test
npm run build
```

## 24. Deliverables

- Working versioned login, logout, and current-user endpoints under `/api/v1/auth`.
- Redis-backed session lifecycle with idle and absolute expiry.
- Factory-based user creation with explicit roles and password policy enforcement.
- Repository, factory, interface, guard, and global common-module patterns in place.
- Redis-backed rate limiting on login.
- Swagger documentation.
- Configurable CORS origins through `FRONTEND_URLS`.
- Updated unit/e2e tests.
- Updated `.env.example`.

## 25. Out of Scope

- Frontend implementation
- Public registration
- Password reset and email verification
- Refresh-token rotation
- Role-based authorization beyond the existing `ADMIN` role
- Admin user-management endpoints
- Multi-device logout
- Additional rate-limiting strategies beyond the single login limiter
