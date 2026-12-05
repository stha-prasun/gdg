import { Transform } from 'class-transformer';
import { normalizeEmail, trimString } from '../normalizers/string.normalizers';

export function Trim() {
  return Transform(({ value }) => trimString(value));
}

export function NormalizeEmail() {
  return Transform(({ value }) => normalizeEmail(value));
}
