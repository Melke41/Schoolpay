import React, { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getSchoolBranding,
  updateSchoolBranding,
  uploadSchoolLogo,
  deleteSchoolLogo,
} from '../../api';
import type { SchoolBrandingRequest } from '../../api';
import type { CalendarType } from '../../utils/calendar';
import { Button } from '../../components/common/Button';
import {
  showSuccess,
  showError,
  showLoadingToast,
  updateToastSuccess,
  updateToastError,
  toastMessages,
  getErrorMessage,
} from '../../utils/toast';

export const SchoolBrandingPage: React.FC = () => {
  const queryClient = useQueryClient();

  const { data: brandingData, isLoading } = useQuery({
    queryKey: ['school-branding'],
    queryFn: getSchoolBranding,
  });

  const branding = brandingData?.data?.data;

  const [schoolName, setSchoolName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [tagline, setTagline] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#46319B');
  const [calendarType, setCalendarType] = useState<CalendarType>('ETHIOPIAN');
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (branding) {
      setSchoolName(branding.name || '');
      setAddress(branding.address || '');
      setPhone(branding.phone || '');
      setTagline(branding.tagline || '');
      setPrimaryColor(branding.primaryColor || '#46319B');
      setCalendarType(branding.calendarType || 'ETHIOPIAN');
    }
  }, [branding]);

  const handleLogoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Client-side validation: max 2MB
    if (file.size > 2 * 1024 * 1024) {
      showError('Logo must be under 2MB');
      return;
    }

    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'];
    if (!validTypes.includes(file.type)) {
      showError('Logo must be JPEG, PNG, WebP, or SVG');
      return;
    }

    // Show preview immediately
    const reader = new FileReader();
    reader.onload = (event) => {
      setLogoPreview(event.target?.result as string);
    };
    reader.readAsDataURL(file);

    // Upload to backend with loading toast
    const toastId = showLoadingToast('Uploading logo...');
    setUploadingLogo(true);
    try {
      await uploadSchoolLogo(file);
      await queryClient.invalidateQueries({ queryKey: ['school-branding'] });
      updateToastSuccess(toastId, toastMessages.logoUploaded);
    } catch (err: unknown) {
      updateToastError(toastId, getErrorMessage(err));
      setLogoPreview(null);
    } finally {
      setUploadingLogo(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleRemoveLogo = async () => {
    if (!window.confirm('Are you sure you want to remove the school logo?')) return;
    setUploadingLogo(true);
    try {
      await deleteSchoolLogo();
      setLogoPreview(null);
      await queryClient.invalidateQueries({ queryKey: ['school-branding'] });
      showSuccess(toastMessages.logoRemoved);
    } catch (err: unknown) {
      showError(getErrorMessage(err));
    } finally {
      setUploadingLogo(false);
    }
  };

  const updateMutation = useMutation({
    mutationFn: (data: SchoolBrandingRequest) => updateSchoolBranding(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['school-branding'] });
      showSuccess(toastMessages.brandingUpdated);
    },
    onError: (err: unknown) => {
      showError(getErrorMessage(err));
    },
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();

    if (primaryColor && !primaryColor.match(/^#[0-9A-Fa-f]{6}$/)) {
      showError('Invalid color format. Use hex: #RRGGBB');
      return;
    }

    updateMutation.mutate({
      name: schoolName,
      address,
      phone,
      tagline,
      primaryColor,
      calendarType,
    });
  };

  const currentLogo = logoPreview || branding?.logoUrl;
  const effectiveInitials = (schoolName || branding?.name || 'SP').substring(0, 2).toUpperCase();

  if (isLoading) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-3 text-[#4B4B53]">
          <div className="w-8 h-8 border-3 border-[#46319B] border-t-transparent rounded-full animate-spin" />
          <p className="text-[18px] md:text-[16px]">Loading school branding...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 tracking-tight">School Branding</h1>
        <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1">
          School identity for receipts, portal, and reports.
        </p>
      </div>

      {/* Card 1: School Logo */}
      <div className="bg-white rounded-2xl shadow-xs border border-gray-100 p-6 space-y-4">
        <h2 className="text-[18px] md:text-[16px] font-semibold text-[#4B4B53] tracking-wider uppercase">School Logo</h2>
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
          <div className="w-28 h-28 rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50 flex items-center justify-center overflow-hidden shrink-0 shadow-inner">
            {currentLogo ? (
              <img
                src={currentLogo}
                alt="School logo"
                className="w-full h-full object-contain p-2"
              />
            ) : (
              <div
                className="w-full h-full flex items-center justify-center text-white text-2xl font-bold tracking-wider"
                style={{ backgroundColor: primaryColor || '#46319B' }}
              >
                {effectiveInitials}
              </div>
            )}
          </div>

          <div className="flex-1 space-y-3 text-center sm:text-left">
            <div>
              <p className="text-[18px] md:text-[16px] font-medium text-gray-800">Upload school emblem or crest</p>
              <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
                Max 2MB · JPEG, PNG, WebP, SVG
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/svg+xml"
                className="hidden"
                onChange={handleLogoSelect}
              />
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={uploadingLogo}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploadingLogo ? 'Uploading...' : currentLogo ? 'Change Logo' : 'Upload Logo'}
              </Button>

              {currentLogo && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={uploadingLogo}
                  onClick={handleRemoveLogo}
                >
                  Remove Logo
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Card 2: School Information */}
        <div className="bg-white rounded-2xl shadow-xs border border-gray-100 p-6 space-y-4">
          <h2 className="text-[18px] md:text-[16px] font-semibold text-[#4B4B53] tracking-wider uppercase">School Information</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-[18px] md:text-[16px] font-semibold text-gray-700 uppercase tracking-wider mb-1">
                School Name
              </label>
              <input
                type="text"
                required
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="e.g. Rift Valley Academy"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E7EC] focus:outline-none focus:ring-2 focus:ring-[#46319B] focus:border-transparent text-[18px] md:text-[16px] transition"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[18px] md:text-[16px] font-semibold text-[#15151B] uppercase tracking-wider mb-1">
                Tagline / Motto <span className="text-[#4B4B53] font-normal">(optional)</span>
              </label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="e.g. Excellence in Education"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E7EC] focus:outline-none focus:ring-2 focus:ring-[#46319B] focus:border-transparent text-[18px] md:text-[16px] transition"
              />
            </div>

            <div>
              <label className="block text-[18px] md:text-[16px] font-semibold text-[#15151B] uppercase tracking-wider mb-1">
                Address
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="e.g. Alaba, SNNPR, Ethiopia"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E7EC] focus:outline-none focus:ring-2 focus:ring-[#46319B] focus:border-transparent text-[18px] md:text-[16px] transition"
              />
            </div>

            <div>
              <label className="block text-[18px] md:text-[16px] font-semibold text-[#15151B] uppercase tracking-wider mb-1">
                Phone Number
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 0911000001"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E7EC] focus:outline-none focus:ring-2 focus:ring-[#46319B] focus:border-transparent text-[18px] md:text-[16px] transition"
              />
            </div>
          </div>
        </div>

        {/* Card 3: Brand Color */}
        <div className="bg-white rounded-2xl shadow-xs border border-[#E1E7EC] p-6 space-y-4">
          <h2 className="text-[18px] md:text-[16px] font-semibold text-[#4B4B53] tracking-wider uppercase">Brand Color</h2>
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className="w-12 h-12 rounded-xl cursor-pointer border border-[#E1E7EC] p-0.5 bg-white shadow-xs"
              />
              <input
                type="text"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                placeholder="#46319B"
                className="w-36 border border-[#E1E7EC] rounded-xl px-3 py-2 text-[18px] md:text-[16px] font-mono uppercase tracking-wide focus:outline-none focus:ring-2 focus:ring-[#46319B] focus:border-transparent"
                pattern="^#[0-9A-Fa-f]{6}$"
              />
            </div>
            <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
              Used in receipts, badges, and PDF reports.
            </p>
          </div>
        </div>

        {/* Card: Academic Calendar */}
        <div className="bg-white rounded-2xl shadow-xs border border-[#E1E7EC] p-6 space-y-4">
          <div>
            <h2 className="text-[18px] md:text-[16px] font-semibold text-[#4B4B53] tracking-wider uppercase">Academic Calendar</h2>
            <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
              Calendar standard for billing cycles and receipts.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label
              className={`flex items-start gap-3 p-4 rounded-xl border-2 cursor-pointer transition ${
                calendarType === 'ETHIOPIAN'
                  ? 'border-[#46319B] bg-[#F3F2F9] text-[#2A1B66]'
                  : 'border-[#E1E7EC] hover:border-[#4B4B53] bg-white text-[#15151B]'
              }`}
            >
              <input
                type="radio"
                name="calendarType"
                value="ETHIOPIAN"
                checked={calendarType === 'ETHIOPIAN'}
                onChange={() => setCalendarType('ETHIOPIAN')}
                className="mt-1.5 text-[#46319B] focus:ring-[#46319B]"
              />
              <div className="space-y-1">
                <p className="text-[18px] md:text-[16px] font-semibold">Ethiopian Calendar (መስከረም – ጳጉሜ)</p>
                <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
                  Ethiopian months (1–13) and academic years (e.g. 2017 E.C.).
                </p>
              </div>
            </label>

            <label
              className={`flex items-start gap-3 p-4 rounded-xl border-2 cursor-pointer transition ${
                calendarType === 'GREGORIAN'
                  ? 'border-[#46319B] bg-[#F3F2F9] text-[#2A1B66]'
                  : 'border-[#E1E7EC] hover:border-[#4B4B53] bg-white text-[#15151B]'
              }`}
            >
              <input
                type="radio"
                name="calendarType"
                value="GREGORIAN"
                checked={calendarType === 'GREGORIAN'}
                onChange={() => setCalendarType('GREGORIAN')}
                className="mt-1.5 text-[#46319B] focus:ring-[#46319B]"
              />
              <div className="space-y-1">
                <p className="text-[18px] md:text-[16px] font-semibold">Gregorian Calendar (Jan – Dec)</p>
                <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
                  Standard Western months and academic years (e.g. 2024/2025).
                </p>
              </div>
            </label>
          </div>
        </div>

        {/* Card 4: Live Preview */}
        <div className="bg-white rounded-2xl shadow-xs border border-gray-100 p-6 space-y-4">
          <h2 className="text-[18px] md:text-[16px] font-semibold text-[#4B4B53] tracking-wider uppercase">Live Preview</h2>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
            Banner preview for receipts and notifications.
          </p>

          <div
            className="rounded-2xl p-5 border-2 flex items-center gap-4 transition-all bg-gradient-to-r from-[#F4F6F8] to-white shadow-xs"
            style={{ borderColor: primaryColor || '#46319B' }}
          >
            {currentLogo ? (
              <img
                src={currentLogo}
                alt="School logo"
                className="w-14 h-14 object-contain rounded-xl bg-white p-1 shadow-xs border border-gray-100"
              />
            ) : (
              <div
                className="w-14 h-14 rounded-xl flex items-center justify-center text-white font-bold text-xl shadow-xs"
                style={{ backgroundColor: primaryColor || '#46319B' }}
              >
                {effectiveInitials}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-lg font-bold text-gray-900 truncate">
                {schoolName || branding?.name || 'School Name'}
              </p>
              {tagline && (
                <p className="text-[18px] md:text-[16px] text-[#4B4B53] truncate">
                  {tagline}
                </p>
              )}
              {address && (
                <p className="text-[18px] md:text-[16px] text-[#4B4B53] truncate mt-0.5">
                  📍 {address} {phone ? `· 📞 ${phone}` : ''}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Action Button */}
        <div className="flex justify-end">
          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={updateMutation.isPending}
            className="w-full sm:w-auto"
          >
            {updateMutation.isPending ? 'Saving Changes...' : 'Save Changes'}
          </Button>
        </div>
      </form>
    </div>
  );
};
