import { useState } from 'react';

export const LoginPage = () => {
  const [loginType, setLoginType] = useState<'admin' | 'parent'>('admin');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    console.log({ loginType, phone, password });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100">
      <div className="bg-white p-8 rounded-lg shadow-md w-full max-w-md">
        <h1 className="text-2xl font-bold text-center mb-6">SchoolPay Login</h1>
        
        <div className="flex mb-6 border-b">
          <button
            className={`flex-1 pb-2 ${loginType === 'admin' ? 'border-b-2 border-blue-600 text-blue-600' : 'text-gray-500'}`}
            onClick={() => setLoginType('admin')}
          >
            Admin Login
          </button>
          <button
            className={`flex-1 pb-2 ${loginType === 'parent' ? 'border-b-2 border-blue-600 text-blue-600' : 'text-gray-500'}`}
            onClick={() => setLoginType('parent')}
          >
            Parent Login
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="mb-4">
            <label className="block text-gray-700 mb-2">Phone Number</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full border rounded px-3 py-2"
              placeholder="Enter phone number"
            />
          </div>
          
          <div className="mb-6">
            <label className="block text-gray-700 mb-2">
              {loginType === 'admin' ? 'Password' : 'PIN'}
            </label>
            <input
              type={loginType === 'admin' ? 'password' : 'text'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border rounded px-3 py-2"
              placeholder={loginType === 'admin' ? 'Enter password' : 'Enter PIN'}
            />
          </div>

          <button
            type="submit"
            className="w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700"
          >
            Login
          </button>
        </form>
      </div>
    </div>
  );
};
