import React from 'react';

interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}

export const Toggle: React.FC<ToggleProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}) => (
  <div className="flex items-center justify-between py-2.5 cursor-pointer select-none">
    <div className="flex flex-col pr-4">
      <span className="text-[18px] md:text-[16px] font-medium text-gray-800">{label}</span>
      {description && (
        <span className="text-[18px] md:text-[16px] text-gray-600 mt-0.5">{description}</span>
      )}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-[background-color,border-color,box-shadow] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none focus:outline-none focus:ring-2 focus:ring-[#46319B] focus:ring-offset-2 ${
        checked ? 'bg-[#46319B]' : 'bg-slate-200'
      } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs ring-0 transition-transform duration-150 ease-out motion-reduce:duration-0 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  </div>
);

export default Toggle;
