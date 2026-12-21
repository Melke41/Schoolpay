export const validateEthiopianPhone = (
  phone: string
): string | undefined => {
  if (!phone) return 'Phone number is required';
  const cleaned = phone.replace(/[\s-]/g, '');
  if (!/^(\+251|251|0)[79]\d{8}$/.test(cleaned)) {
    return 'Invalid phone. Use format: 09XXXXXXXX or 07XXXXXXXX';
  }
  return undefined;
};

export const validateEmail = (
  email: string
): string | undefined => {
  if (!email || !email.trim()) {
    return 'Contact email is required';
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email.trim())) {
    return 'Please enter a valid email address';
  }
  return undefined;
};

export const validateAmount = (
  value: string | number
): string | undefined => {
  const num = typeof value === 'number' ? value : parseFloat(String(value));
  if (isNaN(num) || num <= 0) {
    return 'Amount must be greater than 0';
  }
  if (num > 100000) {
    return 'Amount exceeds maximum allowed (100,000 ETB)';
  }
  return undefined;
};

export const validateName = (
  name: string
): string | undefined => {
  if (!name || name.trim().length < 2) {
    return 'Name must be at least 2 characters';
  }
  if (name.length > 100) {
    return 'Name must be under 100 characters';
  }
  if (/<script|javascript:|on\w+=/i.test(name)) {
    return 'Name contains invalid characters';
  }
  return undefined;
};
