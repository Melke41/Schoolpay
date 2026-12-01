import { useNavigate } from 'react-router-dom';

export const UnauthorizedPage = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F4F6F8]">
      <div className="bg-white p-8 rounded-2xl border border-[#E1E7EC] shadow-md text-center max-w-md mx-4">
        <h1 className="text-2xl font-medium font-['AvenirNextWorld-Medium',sans-serif] text-[#15151B] mb-6">
          403 — You do not have permission to view this page
        </h1>
        <button
          onClick={() => navigate('/login')}
          className="bg-[#C2410C] hover:bg-[#9A2B00] text-white font-medium font-['AvenirNextWorld-Medium',sans-serif] px-6 py-3 rounded-full text-[18px] md:text-[16px] transition-colors"
        >
          Go to Login
        </button>
      </div>
    </div>
  );
};
