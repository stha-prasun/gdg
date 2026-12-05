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

export interface AuthContext {
  sessionToken: string;
  session: SessionEntity;
}
