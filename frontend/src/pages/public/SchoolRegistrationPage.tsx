import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { submitSchoolRegistration, getEthiopianRegions, getCitiesForRegion } from '../../api';
import type { SchoolRegistrationRequest, SchoolRegistrationResponse } from '../../api';
import { Button, Input, SchoolPayLogo, Card, Badge, FileTextIcon, SchoolIcon, BriefcaseIcon } from '../../components/common';
import { validateEthiopianPhone, validateName, validateEmail } from '../../components/common/Input';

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
  const [isOtherCity, setIsOtherCity] = useState(false);
  const [customCity, setCustomCity] = useState('');

  // Fetch reference regions
  const { data: regionsData } = useQuery({
    queryKey: ['ethiopian-regions'],
    queryFn: getEthiopianRegions,
    staleTime: Infinity,
  });

  const regions = Object.keys(regionsData?.data?.data ?? {});

  // Fetch cities for currently selected region
  const { data: citiesData } = useQuery({
    queryKey: ['cities', formData.region],
    queryFn: () => getCitiesForRegion(formData.region || ''),
    enabled: !!formData.region,
  });

  const cities = citiesData?.data?.data ?? [];

  const mutation = useMutation({
    mutationFn: (data: SchoolRegistrationRequest) => submitSchoolRegistration(data),
    onSuccess: (res) => {
      setSubmittedRegistration(res.data.data);
      setApiError(null);
    },
    onError: (err: unknown) => {
      const errorObj = err as { response?: { data?: { message?: string } }; message?: string };
      const msg =
        errorObj.response?.data?.message ||
        errorObj.message ||
        'Registration failed. Please check your details and try again.';
      setApiError(msg);
    },
  });

  const handleChange = <K extends keyof SchoolRegistrationRequest>(
    field: K,
    value: SchoolRegistrationRequest[K]
  ) => {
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

    if (!formData.region || formData.region.trim().length === 0) {
      errors.region = 'Region is required';
    }

    if (!formData.city || formData.city.trim().length === 0) {
      errors.city = 'City is required';
    }

    const contactNameErr = validateName(formData.contactName);
    if (contactNameErr) errors.contactName = contactNameErr;

    const contactPhoneErr = validateEthiopianPhone(formData.contactPhone);
    if (contactPhoneErr) errors.contactPhone = contactPhoneErr;

    const contactEmailErr = validateEmail(formData.contactEmail);
    if (contactEmailErr) errors.contactEmail = contactEmailErr;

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

  // SUCCESS CONFIRMATION VIEW
  if (submittedRegistration) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#715CC6] via-[#5C42B3] to-[#46319B] flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-xl">
          <Card className="text-center p-8 sm:p-10 bg-white shadow-floating rounded-3xl border border-[#E1E7EC]">
            {/* Success Icon */}
            <div className="w-16 h-16 bg-[#E8FBF2] text-[#15C474] rounded-2xl flex items-center justify-center mx-auto mb-5 border border-[#B9F5D6] shadow-subtle">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
              </svg>
            </div>

            <Badge variant="success" size="md" dot className="mb-3">
              Registration Received
            </Badge>

            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#15151B] tracking-tight mb-2">
              Welcome to SchoolPay!
            </h2>
            <p className="text-slate-600 text-sm max-w-md mx-auto mb-6 leading-relaxed">
              Thank you, <span className="font-semibold text-slate-800">{submittedRegistration.contactName}</span>! Your
              institutional application for{' '}
              <span className="font-semibold text-slate-800">{submittedRegistration.schoolName}</span> has been
              submitted.
            </p>

            {/* Reference Badge in .fintech-num */}
            <div className="bg-electric-50/60 border border-electric-200/80 rounded-2xl p-5 mb-6 text-center">
              <p className="text-xs font-bold text-electric-600 uppercase tracking-widest">Official Registration Code</p>
              <p className="text-3xl font-bold text-navy-950 fintech-num tracking-wide mt-1">
                REG-{submittedRegistration.id}
              </p>
              <p className="text-xs text-slate-500 mt-1">Please quote this reference code for administrative inquiries.</p>
            </div>

            {/* Next Steps */}
            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-6 text-left mb-8 space-y-3.5">
              <h3 className="text-sm font-bold text-[#15151B] flex items-center gap-2">
                <FileTextIcon className="w-4 h-4 text-[#46319B]" /> What happens next:
              </h3>
              <ol className="text-sm text-slate-600 space-y-2.5 list-decimal list-inside pl-1">
                <li>
                  <strong className="text-slate-800">Application Verification:</strong> Our onboarding team reviews
                  your school credentials within 24 hours.
                </li>
                <li>
                  <strong className="text-slate-800">Email Credentials Dispatched:</strong> We send an official email
                  with your administrator login phone, temporary password, and portal link to{' '}
                  <span className="font-semibold text-slate-800">
                    {submittedRegistration.contactEmail || 'your registered email'}
                  </span>
                  .
                </li>
                <li>
                  <strong className="text-slate-800">30-Day Free Trial:</strong> Full access to Telebirr/CBE Birr
                  collections and student CSV onboarding begins immediately.
                </li>
              </ol>

              {/* Tip Banner */}
              <div className="mt-4 p-3.5 bg-blue-50/90 border border-blue-200/80 rounded-xl flex items-center gap-2.5 text-xs text-blue-900 font-medium">
                <svg className="w-4 h-4 text-blue-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>Please check your inbox (and spam/junk folder) for the confirmation message.</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button
                variant="primary"
                size="lg"
                onClick={() => navigate('/login')}
                className="w-full sm:w-auto font-bold px-8 shadow-btn-primary"
              >
                Go to Sign In →
              </Button>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  // SPLIT-SCREEN ONBOARDING
  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-pearl">
      {/* LEFT / STICKY PANEL: VALUE PROPOSITION */}
      <div className="lg:col-span-5 bg-gradient-to-br from-[#715CC6] via-[#5C42B3] to-[#46319B] p-8 sm:p-12 lg:p-16 text-white flex flex-col justify-between relative overflow-hidden">
        {/* Living Drifting Aurora Orbs */}
        <div className="absolute top-1/4 -left-12 w-96 h-96 bg-[#FF4800]/20 rounded-full blur-[90px] pointer-events-none animate-blob"></div>
        <div className="absolute bottom-1/4 right-0 w-96 h-96 bg-[#0092F4]/20 rounded-full blur-[100px] pointer-events-none animate-blob-delayed"></div>

        {/* Top Logo */}
        <div className="relative z-10">
          <Link to="/" className="inline-block focus:outline-none mb-8">
            <SchoolPayLogo variant="light" size="md" showBadge badgeText="ETHIOPIA" />
          </Link>

          <div className="space-y-4">
            <Badge variant="orange" size="md">
              30-DAY FREE TRIAL
            </Badge>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight">
              Launch Digital Fee Collection at Your School in Minutes.
            </h1>
            <p className="text-purple-100/90 text-sm sm:text-base leading-relaxed">
              Join leading private schools across Ethiopia eliminating physical bank lines, automated fee tracking, and instant SMS receipts for parents.
            </p>
          </div>

          {/* 3-Point Checklist */}
          <div className="mt-10 space-y-5 border-t border-white/20 pt-8">
            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-xl bg-white/20 text-white font-bold flex items-center justify-center shrink-0 text-sm border border-white/30 backdrop-blur-sm">
                1
              </div>
              <div>
                <h4 className="text-sm font-bold text-white">Submit School Profile</h4>
                <p className="text-xs text-purple-200/80 mt-0.5">Enter your school name, regional state, and administrator contact.</p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-xl bg-white/20 text-white font-bold flex items-center justify-center shrink-0 text-sm border border-white/30 backdrop-blur-sm">
                2
              </div>
              <div>
                <h4 className="text-sm font-bold text-white">Instant REG Tracking & Trial</h4>
                <p className="text-xs text-purple-200/80 mt-0.5">Get your unique REG-ID and start your 30-day trial with all premium features enabled.</p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-xl bg-white/20 text-white font-bold flex items-center justify-center shrink-0 text-sm border border-white/30 backdrop-blur-sm">
                3
              </div>
              <div>
                <h4 className="text-sm font-bold text-white">Import Students & Collect</h4>
                <p className="text-xs text-slate-300 mt-0.5">Upload students via CSV. Parents receive automated payment prompts via Telebirr & CBE.</p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Trust Indicators */}
        <div className="relative z-10 pt-10 border-t border-navy-800/80 flex items-center justify-between text-xs text-slate-400">
          <span>Supported in all 13 Ethiopian regions</span>
          <span>100% Tenant Isolation</span>
        </div>
      </div>

      {/* RIGHT PANEL: SCROLLABLE ONBOARDING FORM */}
      <div className="lg:col-span-7 p-6 sm:p-10 lg:p-14 overflow-y-auto max-h-screen">
        <div className="max-w-2xl mx-auto">
          {/* Header */}
          <div className="mb-8">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight">
              School Registration Application
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Complete your institutional profile to activate your digital payment gateway.
            </p>
          </div>

          {/* API Error Alert */}
          {apiError && (
            <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2.5 animate-in fade-in duration-200">
              <span className="text-lg shrink-0">⚠️</span>
              <span className="font-medium">{apiError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-8">
            {/* SECTION 1: SCHOOL INFORMATION */}
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200/80 shadow-subtle space-y-5">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <SchoolIcon className="w-5 h-5 text-[#46319B]" />
                <h3 className="text-sm font-bold text-[#15151B] uppercase tracking-wider">
                  School Information
                </h3>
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
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      School Type
                    </label>
                    <select
                      className="w-full h-[46px] border-[1.5px] border-slate-300 rounded-[10px] px-3.5 py-2.5 text-sm outline-none focus:ring-4 focus:ring-electric-500/15 focus:border-[#0075E1] bg-white transition-all"
                      value={formData.schoolType}
                      onChange={(e) => handleChange('schoolType', e.target.value as 'PRIVATE' | 'NGO' | 'GOVERNMENT')}
                    >
                      <option value="PRIVATE">Private School</option>
                      <option value="NGO">NGO / Charity School</option>
                      <option value="GOVERNMENT">Government / Public School</option>
                    </select>
                  </div>

                  {/* Region Select */}
                  <div>
                    <label htmlFor="school-region-select" className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Region *
                    </label>
                    <select
                      id="school-region-select"
                      name="region"
                      value={formData.region}
                      onChange={(e) => {
                        const newRegion = e.target.value;
                        setFormData((prev) => ({
                          ...prev,
                          region: newRegion,
                          city: '',
                        }));
                        setIsOtherCity(false);
                        setCustomCity('');
                        if (formErrors.region) {
                          setFormErrors((prev) => {
                            const next = { ...prev };
                            delete next.region;
                            return next;
                          });
                        }
                      }}
                      className="w-full h-[46px] border-[1.5px] border-slate-300 rounded-[10px] px-3.5 py-2.5 text-sm outline-none focus:ring-4 focus:ring-electric-500/15 focus:border-[#0075E1] bg-white transition-all"
                    >
                      <option value="">Select Region *</option>
                      {regions.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    {formErrors.region && (
                      <p className="text-xs text-red-600 mt-1 font-medium">{formErrors.region}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* City Select */}
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      City *
                    </label>
                    {formData.region ? (
                      <div className="space-y-2">
                        <select
                          id="school-city-select"
                          name="city"
                          value={isOtherCity ? 'Other' : formData.city}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === 'Other') {
                              setIsOtherCity(true);
                              setFormData((prev) => ({ ...prev, city: '' }));
                            } else {
                              setIsOtherCity(false);
                              setFormData((prev) => ({ ...prev, city: val }));
                            }
                            if (formErrors.city) {
                              setFormErrors((prev) => {
                                const next = { ...prev };
                                delete next.city;
                                return next;
                              });
                            }
                          }}
                          className="w-full h-[46px] border-[1.5px] border-slate-300 rounded-[10px] px-3.5 py-2.5 text-sm outline-none focus:ring-4 focus:ring-electric-500/15 focus:border-[#0075E1] bg-white transition-all"
                        >
                          <option value="">Select City in {formData.region} *</option>
                          {cities.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                          <option value="Other">Other (Type custom city)</option>
                        </select>

                        {isOtherCity && (
                          <Input
                            placeholder="Enter city name *"
                            value={customCity}
                            onChange={(e) => {
                              setCustomCity(e.target.value);
                              setFormData((prev) => ({ ...prev, city: e.target.value }));
                            }}
                            error={formErrors.city}
                            required
                          />
                        )}
                      </div>
                    ) : (
                      <div className="w-full h-[46px] border-[1.5px] border-dashed border-slate-300 rounded-[10px] px-3.5 py-3 text-sm text-slate-400 bg-slate-50 flex items-center">
                        Select region first to choose city
                      </div>
                    )}
                    {formErrors.city && !isOtherCity && (
                      <p className="text-xs text-red-600 mt-1 font-medium">{formErrors.city}</p>
                    )}
                  </div>

                  <Input
                    label="School Phone Number *"
                    type="text"
                    placeholder="09XXXXXXXX or 07XXXXXXXX"
                    value={formData.schoolPhone}
                    onChange={(e) => handleChange('schoolPhone', e.target.value)}
                    error={formErrors.schoolPhone}
                    hint="Format: 09XXXXXXXX or 07XXXXXXXX"
                    required
                  />
                </div>

                <Input
                  label="School Physical Address"
                  type="text"
                  placeholder="e.g. Bole Subcity, Woreda 03, House 412"
                  value={formData.schoolAddress || ''}
                  onChange={(e) => handleChange('schoolAddress', e.target.value)}
                />

                <Input
                  label="Estimated Student Enrollment"
                  type="number"
                  min="1"
                  placeholder="e.g. 650"
                  value={formData.estimatedStudentCount ?? ''}
                  onChange={(e) =>
                    handleChange('estimatedStudentCount', e.target.value ? parseInt(e.target.value, 10) : undefined)
                  }
                  error={formErrors.estimatedStudentCount}
                  hint="Used to configure initial database capacity"
                />
              </div>
            </div>

            {/* SECTION 2: ADMINISTRATOR CONTACT */}
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200/80 shadow-subtle space-y-5">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <BriefcaseIcon className="w-5 h-5 text-[#46319B]" />
                <div>
                  <h3 className="text-sm font-bold text-[#15151B] uppercase tracking-wider">
                    School Administrator Contact
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    This user will receive login credentials with full administrative privileges.
                  </p>
                </div>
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
                    placeholder="09XXXXXXXX or 07XXXXXXXX"
                    value={formData.contactPhone}
                    onChange={(e) => handleChange('contactPhone', e.target.value)}
                    error={formErrors.contactPhone}
                    hint="This will be your administrative login phone"
                    required
                  />

                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Your Institutional Role
                    </label>
                    <select
                      className="w-full h-[46px] border-[1.5px] border-slate-300 rounded-[10px] px-3.5 py-2.5 text-sm outline-none focus:ring-4 focus:ring-electric-500/15 focus:border-[#0075E1] bg-white transition-all"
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
                  label="Email Address (Required for Credentials) *"
                  type="email"
                  placeholder="director@school.et"
                  value={formData.contactEmail || ''}
                  onChange={(e) => handleChange('contactEmail', e.target.value)}
                  error={formErrors.contactEmail}
                  hint="Your administrator login credentials and temporary password will be sent to this email upon review."
                  required
                />
              </div>
            </div>

            {/* ACTION BUTTONS */}
            <div className="space-y-4 pt-2">
              <Button
                type="submit"
                variant="orange"
                size="lg"
                loading={mutation.isPending}
                disabled={mutation.isPending}
                iconArrow
                className="w-full justify-center text-base font-bold shadow-btn-orange hover:shadow-btn-orange-hover rounded-full"
              >
                Submit Application & Start Free Trial
              </Button>

              <div className="text-center pt-2">
                <p className="text-sm text-slate-500">
                  Already registered?{' '}
                  <Link to="/login" className="font-bold text-[#46319B] hover:text-[#382580] hover:underline">
                    Sign in to Portal →
                  </Link>
                </p>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default SchoolRegistrationPage;
