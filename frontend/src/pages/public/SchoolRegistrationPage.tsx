import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { submitSchoolRegistration } from '../../api';
import type { SchoolRegistrationRequest, SchoolRegistrationResponse } from '../../api';
import { Button } from '../../components/common/Button';
import { Input, validateEthiopianPhone, validateName } from '../../components/common/Input';
import { Card } from '../../components/common/Card';

export const SchoolRegistrationPage: React.FC = () => {
  const navigate = useNavigate();

  // Form state
  const [formData, setFormData] = useState<SchoolRegistrationRequest>({
    schoolName: '',
    schoolAddress: '',
    schoolPhone: '',
    schoolType: 'PRIVATE',
    estimatedStudentCount: undefined,
    city: '',
    region: '',
    contactName: '',
    contactPhone: '',
    contactEmail: '',
    contactRole: 'Director',
  });

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [submittedRegistration, setSubmittedRegistration] = useState<SchoolRegistrationResponse | null>(null);

  const mutation = useMutation({
    mutationFn: (data: SchoolRegistrationRequest) => submitSchoolRegistration(data),
    onSuccess: (res) => {
      setSubmittedRegistration(res.data.data);
      setApiError(null);
    },
    onError: (err: any) => {
      const msg = err.response?.data?.message || err.message || 'Registration failed. Please check your details and try again.';
      setApiError(msg);
    },
  });

  const handleChange = (field: keyof SchoolRegistrationRequest, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (formErrors[field]) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const validate = (): boolean => {
    const errors: Record<string, string> = {};

    const nameErr = validateName(formData.schoolName);
    if (nameErr) errors.schoolName = nameErr;

    const schoolPhoneErr = validateEthiopianPhone(formData.schoolPhone);
    if (schoolPhoneErr) errors.schoolPhone = schoolPhoneErr;

    if (!formData.city || formData.city.trim().length === 0) {
      errors.city = 'City is required';
    }

    const contactNameErr = validateName(formData.contactName);
    if (contactNameErr) errors.contactName = contactNameErr;

    const contactPhoneErr = validateEthiopianPhone(formData.contactPhone);
    if (contactPhoneErr) errors.contactPhone = contactPhoneErr;

    if (formData.estimatedStudentCount !== undefined && formData.estimatedStudentCount !== null) {
      if (formData.estimatedStudentCount < 1) {
        errors.estimatedStudentCount = 'Student count must be positive';
      }
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setApiError(null);

    if (!validate()) {
      return;
    }

    mutation.mutate(formData);
  };

  // SUCCESS VIEW
  if (submittedRegistration) {
    return (
      <div className="min-h-screen bg-linear-to-b from-blue-50 to-gray-100 py-12 px-4 flex flex-col justify-center items-center">
        <div className="w-full max-w-lg">
          <Card className="text-center p-8 bg-white shadow-xl rounded-2xl border border-gray-100">
            {/* Success Icon */}
            <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-9 h-9" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
              </svg>
            </div>

            <h2 className="text-2xl font-bold text-gray-900 mb-2">Registration Submitted!</h2>
            <p className="text-gray-600 mb-6">
              Thank you, <span className="font-semibold text-gray-800">{submittedRegistration.contactName}</span>!
              Your registration for <span className="font-semibold text-gray-800">{submittedRegistration.schoolName}</span> has been received.
            </p>

            {/* Reference Badge */}
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6">
              <p className="text-xs font-semibold text-blue-600 uppercase tracking-wider">Reference Code</p>
              <p className="text-2xl font-mono font-bold text-blue-900 mt-0.5">REG-{submittedRegistration.id}</p>
              <p className="text-xs text-blue-700 mt-1">Keep this reference for your records.</p>
            </div>

            {/* Next Steps */}
            <div className="bg-gray-50 border border-gray-200 rounded-xl p-5 text-left mb-6 space-y-3">
              <h3 className="text-sm font-semibold text-gray-800 flex items-center gap-2">
                <span>📋</span> What happens next:
              </h3>
              <ol className="text-sm text-gray-600 space-y-2 list-decimal list-inside pl-1">
                <li><strong className="text-gray-700">Review:</strong> Our support team reviews your school application.</li>
                <li><strong className="text-gray-700">SMS Credentials:</strong> You receive an SMS with temporary login details.</li>
                <li><strong className="text-gray-700">30-Day Trial:</strong> Your 30-day free trial starts immediately upon approval.</li>
              </ol>
              <p className="text-xs text-gray-500 pt-1">
                ⏱️ We will contact you via phone or SMS within 24 hours.
              </p>
            </div>

            <p className="text-xs text-gray-500 mb-6">
              Questions? Reach us at{' '}
              <a href="mailto:support@schoolpay.et" className="text-blue-600 underline font-medium">
                support@schoolpay.et
              </a>
            </p>

            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button
                variant="primary"
                onClick={() => navigate('/login')}
                className="w-full sm:w-auto"
              >
                Go to Login →
              </Button>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  // REGISTRATION FORM
  return (
    <div className="min-h-screen bg-gray-50 py-10 px-4 flex flex-col justify-center items-center">
      <div className="w-full max-w-xl">
        {/* Header Branding */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 bg-blue-600 text-white font-bold text-xl rounded-xl shadow-md mb-3">
            SP
          </div>
          <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Register Your School</h1>
          <p className="text-sm text-gray-600 mt-1">
            Join Ethiopia's school payment network — digital fee collections via Telebirr & CBE Birr
          </p>
        </div>

        <Card className="p-6 sm:p-8 bg-white shadow-lg rounded-2xl border border-gray-100">
          {apiError && (
            <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2">
              <span className="shrink-0">⚠️</span>
              <span>{apiError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Section 1: School Information */}
            <div>
              <div className="border-b border-gray-200 pb-2 mb-4">
                <h2 className="text-xs font-bold text-blue-800 uppercase tracking-wider flex items-center gap-1.5">
                  <span>🏫</span> School Information
                </h2>
              </div>

              <div className="space-y-4">
                <Input
                  label="School Name *"
                  type="text"
                  placeholder="e.g. Blue Nile Academy"
                  value={formData.schoolName}
                  onChange={(e) => handleChange('schoolName', e.target.value)}
                  error={formErrors.schoolName}
                  required
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      School Type
                    </label>
                    <select
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                      value={formData.schoolType}
                      onChange={(e) => handleChange('schoolType', e.target.value as any)}
                    >
                      <option value="PRIVATE">Private School</option>
                      <option value="NGO">NGO / Charity School</option>
                      <option value="GOVERNMENT">Government / Public School</option>
                    </select>
                  </div>

                  <Input
                    label="City *"
                    type="text"
                    placeholder="e.g. Hawassa"
                    value={formData.city}
                    onChange={(e) => handleChange('city', e.target.value)}
                    error={formErrors.city}
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Region"
                    type="text"
                    placeholder="e.g. Sidama"
                    value={formData.region || ''}
                    onChange={(e) => handleChange('region', e.target.value)}
                  />

                  <Input
                    label="School Phone Number *"
                    type="text"
                    placeholder="09XXXXXXXX"
                    value={formData.schoolPhone}
                    onChange={(e) => handleChange('schoolPhone', e.target.value)}
                    error={formErrors.schoolPhone}
                    hint="Format: 09XXXXXXXX or 07XXXXXXXX"
                    required
                  />
                </div>

                <Input
                  label="School Address"
                  type="text"
                  placeholder="e.g. Main Street, Near Commercial Bank"
                  value={formData.schoolAddress || ''}
                  onChange={(e) => handleChange('schoolAddress', e.target.value)}
                />

                <div>
                  <Input
                    label="Estimated Number of Students"
                    type="number"
                    min="1"
                    placeholder="e.g. 500"
                    value={formData.estimatedStudentCount ?? ''}
                    onChange={(e) =>
                      handleChange(
                        'estimatedStudentCount',
                        e.target.value ? parseInt(e.target.value, 10) : undefined
                      )
                    }
                    error={formErrors.estimatedStudentCount}
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Contact Person */}
            <div className="pt-2">
              <div className="border-b border-gray-200 pb-2 mb-4">
                <h2 className="text-xs font-bold text-blue-800 uppercase tracking-wider flex items-center gap-1.5">
                  <span>👤</span> Contact Person (School Administrator)
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  This person will be designated as the school administrator with login privileges.
                </p>
              </div>

              <div className="space-y-4">
                <Input
                  label="Full Name *"
                  type="text"
                  placeholder="e.g. Birtukan Tadesse"
                  value={formData.contactName}
                  onChange={(e) => handleChange('contactName', e.target.value)}
                  error={formErrors.contactName}
                  required
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Contact Phone Number *"
                    type="text"
                    placeholder="09XXXXXXXX"
                    value={formData.contactPhone}
                    onChange={(e) => handleChange('contactPhone', e.target.value)}
                    error={formErrors.contactPhone}
                    hint="This will be your login phone number"
                    required
                  />

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Your Role at School
                    </label>
                    <select
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                      value={formData.contactRole}
                      onChange={(e) => handleChange('contactRole', e.target.value)}
                    >
                      <option value="Director">Director</option>
                      <option value="Principal">Principal</option>
                      <option value="Vice Director">Vice Director</option>
                      <option value="Accountant">Accountant</option>
                      <option value="Finance Officer">Finance Officer</option>
                      <option value="School Owner">School Owner</option>
                      <option value="Administrator">Administrator</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>

                <Input
                  label="Email (optional)"
                  type="email"
                  placeholder="e.g. director@bluenile.et"
                  value={formData.contactEmail || ''}
                  onChange={(e) => handleChange('contactEmail', e.target.value)}
                />
              </div>
            </div>

            {/* Actions */}
            <div className="pt-4 space-y-4">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={mutation.isPending}
                disabled={mutation.isPending}
                className="w-full justify-center text-base py-3"
              >
                Submit Registration
              </Button>

              <div className="text-center">
                <p className="text-sm text-gray-600">
                  Already have an account?{' '}
                  <Link
                    to="/login"
                    className="font-medium text-blue-600 hover:text-blue-800 hover:underline"
                  >
                    Login here →
                  </Link>
                </p>
              </div>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
};

export default SchoolRegistrationPage;
