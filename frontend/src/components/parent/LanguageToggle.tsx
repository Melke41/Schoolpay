import { useLanguage } from '../../i18n/LanguageContext';

export const LanguageToggle = () => {
  const { language, setLanguage } = useLanguage();

  return (
    <div className="flex items-center bg-gray-100 rounded-full p-0.5 gap-0.5 border border-gray-200 shadow-xs">
      <button
        type="button"
        onClick={() => setLanguage('en')}
        className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
          language === 'en'
            ? 'bg-white text-gray-900 shadow-xs'
            : 'text-gray-500 hover:text-gray-700'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLanguage('am')}
        className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
          language === 'am'
            ? 'bg-white text-gray-900 shadow-xs'
            : 'text-gray-500 hover:text-gray-700'
        }`}
      >
        አማ
      </button>
    </div>
  );
};

export default LanguageToggle;
