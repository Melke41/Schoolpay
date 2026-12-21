import { describe, expect, it } from 'vitest';
import { validateEmail, validateEthiopianPhone, validateName } from './validation';

describe('Input Validation Helpers', () => {
  describe('validateEmail', () => {
    it('returns error when email is empty or whitespace', () => {
      expect(validateEmail('')).toBe('Contact email is required');
      expect(validateEmail('   ')).toBe('Contact email is required');
    });

    it('returns error for invalid email formats', () => {
      expect(validateEmail('invalid-email')).toBe('Please enter a valid email address');
      expect(validateEmail('user@')).toBe('Please enter a valid email address');
      expect(validateEmail('user@domain')).toBe('Please enter a valid email address');
      expect(validateEmail('@domain.com')).toBe('Please enter a valid email address');
      expect(validateEmail('user domain@test.com')).toBe('Please enter a valid email address');
    });

    it('returns undefined for valid emails', () => {
      expect(validateEmail('admin@school.et')).toBeUndefined();
      expect(validateEmail('info.principal@education.gov.et')).toBeUndefined();
      expect(validateEmail('finance+school@domain.com')).toBeUndefined();
    });
  });

  describe('validateEthiopianPhone', () => {
    it('returns error when phone is empty', () => {
      expect(validateEthiopianPhone('')).toBe('Phone number is required');
    });

    it('validates 09 and 07 prefixes', () => {
      expect(validateEthiopianPhone('0912345678')).toBeUndefined();
      expect(validateEthiopianPhone('0712345678')).toBeUndefined();
      expect(validateEthiopianPhone('+251912345678')).toBeUndefined();
      expect(validateEthiopianPhone('0812345678')).toBe('Invalid phone. Use format: 09XXXXXXXX or 07XXXXXXXX');
    });
  });

  describe('validateName', () => {
    it('validates minimum length', () => {
      expect(validateName('A')).toBe('Name must be at least 2 characters');
      expect(validateName('Abebe')).toBeUndefined();
    });
  });
});
