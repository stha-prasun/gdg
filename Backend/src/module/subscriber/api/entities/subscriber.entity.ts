export class SubscriberEntity {
  constructor(
    public readonly id: string,
    public readonly email: string,
    public readonly isActive: boolean,
    public readonly confirmToken: string | null,
    public readonly confirmedAt: Date | null,
    public readonly unsubscribeToken: string,
    public readonly createdAt: Date,
    public readonly updatedAt: Date,
  ) {}

  toPublic() {
    return {
      id: this.id,
      email: this.email,
      isActive: this.isActive,
    };
  }
}
