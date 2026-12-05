import 'reflect-metadata';
import { validate } from 'class-validator';
import { MaxByteLength } from './max-byte-length.validator';

class Sample {
  @MaxByteLength(72)
  value: string;
}

async function validateValue(value: string) {
  const sample = new Sample();
  sample.value = value;

  return validate(sample);
}

describe('MaxByteLength', () => {
  it('accepts a value of exactly 72 ASCII bytes', async () => {
    const errors = await validateValue('a'.repeat(72));

    expect(errors).toHaveLength(0);
  });

  it('rejects a value over 72 ASCII bytes', async () => {
    const errors = await validateValue('a'.repeat(73));

    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('value');
  });

  it('rejects a multibyte value whose UTF-8 size exceeds 72 bytes', async () => {
    const value = 'é'.repeat(37);

    expect(Buffer.byteLength(value, 'utf8')).toBeGreaterThan(72);

    const errors = await validateValue(value);

    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('value');
  });

  it('accepts a multibyte value within the byte limit', async () => {
    const value = 'é'.repeat(36);

    expect(Buffer.byteLength(value, 'utf8')).toBe(72);

    const errors = await validateValue(value);

    expect(errors).toHaveLength(0);
  });
});
