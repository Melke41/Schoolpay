import { toast } from 'sonner';

// Standardized toast functions for SchoolPay
// Use these everywhere — never call toast() directly

export const showSuccess = (message: string) => {
  toast.success(message, {
    duration: 3000,
  });
};

export const showError = (message: string) => {
  toast.error(message, {
    duration: 5000, // errors stay longer
  });
};

export const showWarning = (message: string) => {
  toast.warning(message, {
    duration: 4000,
  });
};

export const showInfo = (message: string) => {
  toast.info(message, {
    duration: 3000,
  });
};

// For async operations — shows loading → 
// then updates to success or error
export const showLoadingToast = (
  message: string
): string | number => {
  return toast.loading(message);
};

export const updateToastSuccess = (
  id: string | number,
  message: string
) => {
  toast.success(message, { id });
};

export const updateToastError = (
  id: string | number,
  message: string
) => {
  toast.error(message, { id });
};

// Common SchoolPay messages
export const toastMessages = {
  // Payment
  paymentSuccess: 'Payment confirmed successfully!',
  paymentFailed: 'Payment failed. Please try again.',
  paymentPending: 'Payment is being processed...',

  // Student
  studentCreated: 'Student added successfully',
  studentUpdated: 'Student updated successfully',
  studentDeactivated: 'Student deactivated',
  studentReactivated: 'Student reactivated',

  // Fee
  feeCreated: 'Fee type created successfully',
  feeUpdated: 'Fee type updated successfully',
  feeDeactivated: 'Fee type deactivated',

  // Payment recording
  cashRecorded: 'Cash payment recorded successfully',

  // Reminders
  reminderSent: 'Reminder sent successfully',
  bulkReminderSent: (count: number) =>
    `Reminders sent to ${count} parents`,

  // Branding
  brandingUpdated: 'School branding updated',
  logoUploaded: 'Logo uploaded successfully',
  logoRemoved: 'Logo removed',

  // Profile
  nameUpdated: 'Name updated successfully',
  passwordChanged: 'Password changed successfully',
  pinChanged: 'PIN changed successfully',
  preferencesUpdated: 'Preferences saved',

  // Import
  importComplete: (success: number, errors: number) =>
    `${success} students imported` +
    (errors > 0 ? `, ${errors} errors` : ''),

  // Auth
  loggedOut: 'Logged out successfully',

  // Generic
  savedSuccessfully: 'Saved successfully',
  deletedSuccessfully: 'Deleted successfully',
  networkError: 'Network error. Please try again.',
  unknownError: 'Something went wrong. Try again.',
};

// Extract error message from axios errors and format with Report ID if available
export const getErrorMessage = (
  error: unknown
): string => {
  if (error && typeof error === 'object') {
    const axiosError = error as {
      response?: {
        data?: {
          message?: string;
          error?: string;
          requestId?: string;
        };
        headers?: Record<string, string | undefined>;
      };
      message?: string;
    };

    const requestId =
      axiosError.response?.data?.requestId ||
      axiosError.response?.headers?.['x-request-id'];

    const baseMessage =
      axiosError.response?.data?.message ||
      axiosError.response?.data?.error ||
      axiosError.message ||
      toastMessages.unknownError;

    if (requestId && requestId.trim()) {
      return `${baseMessage} (Reference: ${requestId.trim()})`;
    }

    return baseMessage;
  }
  return toastMessages.unknownError;
};
