import React, { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getSchoolBranding,
  updateSchoolBranding,
  uploadSchoolLogo,
  deleteSchoolLogo,
} from '../../api';
import type { SchoolBrandingRequest } from '../../api';
import { Button } from '../../components/common/Button';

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
  const [primaryColor, setPrimaryColor] = useState('#1A56DB');
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (branding) {
      setSchoolName(branding.name || '');
      setAddress(branding.address || '');
      setPhone(branding.phone || '');
      setTagline(branding.tagline || '');
      setPrimaryColor(branding.primaryColor || '#1A56DB');
    }
  }, [branding]);

  const handleLogoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setSuccess(null);

    // Client-side validation: max 2MB
    if (file.size > 2 * 1024 * 1024) {
      setError('Logo must be under 2MB');
      return;
    }

    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'];
    if (!validTypes.includes(file.type)) {
      setError('Logo must be JPEG, PNG, WebP, or SVG');
      return;
    }

    // Show preview immediately
    const reader = new FileReader();
    reader.onload = (event) => {
      setLogoPreview(event.target?.result as string);
    };
    reader.readAsDataURL(file);

    // Upload to backend
    setUploadingLogo(true);
    try {
      await uploadSchoolLogo(file);
      await queryClient.invalidateQueries({ queryKey: ['school-branding'] });
      setSuccess('Logo uploaded successfully');
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Upload failed. Please try again.';
      setError(message);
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
    setError(null);
    setSuccess(null);
    setUploadingLogo(true);
    try {
      await deleteSchoolLogo();
      setLogoPreview(null);
      await queryClient.invalidateQueries({ queryKey: ['school-branding'] });
      setSuccess('Logo removed successfully');
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to remove logo';
      setError(message);
    } finally {
      setUploadingLogo(false);
    }
  };

  const updateMutation = useMutation({
    mutationFn: (data: SchoolBrandingRequest) => updateSchoolBranding(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['school-branding'] });
      setSuccess('School branding saved successfully');
      setError(null);
    },
    onError: (err: unknown) => {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to update branding';
      setError(message);
      setSuccess(null);
    },
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (primaryColor && !primaryColor.match(/^#[0-9A-Fa-f]{6}$/)) {
      setError('Invalid color format. Use hex: #RRGGBB');
      return;
    }

    updateMutation.mutate({
      name: schoolName,
      address,
      phone,
      tagline,
      primaryColor,
    });
  };

  const currentLogo = logoPreview || branding?.logoUrl;
  const effectiveInitials = (schoolName || branding?.name || 'SP').substring(0, 2).toUpperCase();

  if (isLoading) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-3 text-gray-500">
          <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm">Loading school branding...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 tracking-tight">School Branding</h1>
        <p className="text-sm text-gray-500 mt-1">
          Customize your school’s public identity across the admin dashboard, parent portal, receipts, and reports.
        </p>
      </div>

      {/* Notifications */}
      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center justify-between">
          <div className="flex items-center gap-2">
            <svg className="w-5 h-5 text-red-500 shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            <span>{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700 font-bold ml-4">
            ×
          </button>
        </div>
      )}

      {success && (
        <div className="p-4 rounded-xl bg-green-50 border border-green-200 text-green-700 text-sm flex items-center justify-between">
          <div className="flex items-center gap-2">
            <svg className="w-5 h-5 text-green-500 shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
            <span>{success}</span>
          </div>
          <button onClick={() => setSuccess(null)} className="text-green-500 hover:text-green-700 font-bold ml-4">
            ×
          </button>
        </div>
      )}

      {/* Card 1: School Logo */}
      <div className="bg-white rounded-2xl shadow-xs border border-gray-100 p-6 space-y-4">
        <h2 className="text-sm font-semibold text-gray-500 tracking-wider uppercase">School Logo</h2>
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
                style={{ backgroundColor: primaryColor || '#1A56DB' }}
              >
                {effectiveInitials}
              </div>
            )}
          </div>

          <div className="flex-1 space-y-3 text-center sm:text-left">
            <div>
              <p className="text-sm font-medium text-gray-800">Upload school emblem or crest</p>
              <p className="text-xs text-gray-400 mt-0.5">
                Max 2MB · Supported formats: JPEG, PNG, WebP, SVG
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
          <h2 className="text-sm font-semibold text-gray-500 tracking-wider uppercase">School Information</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                School Name
              </label>
              <input
                type="text"
                required
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="e.g. Rift Valley Academy"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm transition"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Tagline / Motto <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="e.g. Excellence in Education"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Address
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="e.g. Alaba, SNNPR, Ethiopia"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Phone Number
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 0911000001"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm transition"
              />
            </div>
          </div>
        </div>

        {/* Card 3: Brand Color */}
        <div className="bg-white rounded-2xl shadow-xs border border-gray-100 p-6 space-y-4">
          <h2 className="text-sm font-semibold text-gray-500 tracking-wider uppercase">Brand Color</h2>
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className="w-12 h-12 rounded-xl cursor-pointer border border-gray-200 p-0.5 bg-white shadow-xs"
              />
              <input
                type="text"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                placeholder="#1A56DB"
                className="w-32 border border-gray-300 rounded-xl px-3 py-2 text-sm font-mono uppercase tracking-wide focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                pattern="^#[0-9A-Fa-f]{6}$"
              />
            </div>
            <p className="text-xs text-gray-500">
              This color appears in your receipts, badges, and PDF reports.
            </p>
          </div>
        </div>

        {/* Card 4: Live Preview */}
        <div className="bg-white rounded-2xl shadow-xs border border-gray-100 p-6 space-y-4">
          <h2 className="text-sm font-semibold text-gray-500 tracking-wider uppercase">Live Preview</h2>
          <p className="text-xs text-gray-400">
            Preview of your school banner in receipts and parent notifications.
          </p>

          <div
            className="rounded-2xl p-5 border-2 flex items-center gap-4 transition-all bg-gradient-to-r from-gray-50 to-white shadow-xs"
            style={{ borderColor: primaryColor || '#1A56DB' }}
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
                style={{ backgroundColor: primaryColor || '#1A56DB' }}
              >
                {effectiveInitials}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-lg font-bold text-gray-900 truncate">
                {schoolName || branding?.name || 'School Name'}
              </p>
              {tagline && (
                <p className="text-sm text-gray-500 truncate">
                  {tagline}
                </p>
              )}
              {address && (
                <p className="text-xs text-gray-400 truncate mt-0.5">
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
