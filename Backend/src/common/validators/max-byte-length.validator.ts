import {
  Validate,
  type ValidationArguments,
  ValidatorConstraint,
  type ValidatorConstraintInterface,
} from 'class-validator';

@ValidatorConstraint({ name: 'maxByteLength' })
export class MaxByteLengthConstraint implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments): boolean {
    return (
      typeof value === 'string' &&
      Buffer.byteLength(value, 'utf8') <= (args.constraints[0] as number)
    );
  }

  defaultMessage(args: ValidationArguments): string {
    return `$property must be at most ${args.constraints[0]} bytes`;
  }
}

export function MaxByteLength(maxBytes: number) {
  return Validate(MaxByteLengthConstraint, [maxBytes]);
}
