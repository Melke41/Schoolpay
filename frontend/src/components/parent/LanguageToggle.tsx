import { useLanguage } from '../../i18n/LanguageContext';

export const LanguageToggle = () => {
  const { language, setLanguage } = useLanguage();

  return (
    <div className="flex items-center bg-gray-100 rounded-full p-0.5 gap-0.5 border border-gray-200 shadow-xs">
      <button
        type="button"
        onClick={() => setLanguage('en')}
        className={`px-3 py-1 rounded-full text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer focus:outline-none ${
          language === 'en'
            ? 'bg-white text-gray-900 shadow-xs'
            : 'text-gray-500 [@media(hover:hover)]:hover:text-gray-900'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLanguage('am')}
        className={`px-3 py-1 rounded-full text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer focus:outline-none ${
          language === 'am'
            ? 'bg-white text-gray-900 shadow-xs'
            : 'text-gray-500 [@media(hover:hover)]:hover:text-gray-900'
        }`}
      >
        አማ
      </button>
    </div>
  );
};

export default LanguageToggle;
