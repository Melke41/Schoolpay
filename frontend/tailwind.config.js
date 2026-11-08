/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: '#1a56db',
        navy: {
          950: '#070C1B',
          900: '#0B132B',
          800: '#1C2541',
          700: '#243356',
          600: '#3A506B',
        },
        electric: {
          50: '#EFF6FF',
          100: '#DBEAFE',
          500: '#0075E1',
          600: '#0060BA',
          700: '#004B91',
        },
        emerald: {
          50: '#ECFDF5',
          100: '#D1FAE5',
          500: '#10B981',
          600: '#059669',
          700: '#047857',
        },
        amber: {
          50: '#FFFBEB',
          100: '#FEF3C7',
          500: '#F59E0B',
          600: '#D97706',
          700: '#B45309',
        },
        telebirr: {
          DEFAULT: '#0072BC',
          light: '#EBF5FB',
          border: '#B9DDF2',
        },
        cbe: {
          DEFAULT: '#6C2D82',
          light: '#F7EEFA',
          border: '#E8C8F0',
        },
        pearl: {
          DEFAULT: '#F8FAFC',
          50: '#F8FAFC',
          100: '#F1F5F9',
        },
        surface: {
          canvas: '#F8FAFC',
          card: '#FFFFFF',
          subtle: '#F1F5F9',
          dark: '#0B132B',
          'dark-card': '#1C2541',
          'dark-elevated': '#243356',
        },
        sp: {
          navy: {
            950: '#070C1B',
            900: '#0B132B',
            800: '#1C2541',
            700: '#243356',
            600: '#3A506B',
          },
          blue: {
            50: '#EFF6FF',
            100: '#DBEAFE',
            500: '#0075E1',
            600: '#0060BA',
            700: '#004B91',
          },
          emerald: {
            50: '#ECFDF5',
            100: '#D1FAE5',
            500: '#10B981',
            600: '#059669',
            700: '#047857',
          },
          amber: {
            50: '#FFFBEB',
            100: '#FEF3C7',
            500: '#F59E0B',
            600: '#D97706',
            700: '#B45309',
          },
          telebirr: {
            DEFAULT: '#0072BC',
            light: '#EBF5FB',
          },
          cbe: {
            DEFAULT: '#6C2D82',
            light: '#F7EEFA',
          },
          surface: {
            canvas: '#F8FAFC',
            card: '#FFFFFF',
            subtle: '#F1F5F9',
            dark: '#0B132B',
          },
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', '"Noto Sans Ethiopic"', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'sans-serif'],
        mono: ['"Barlow Semi Condensed"', '"DIN Alternate"', '"Roboto Condensed"', 'monospace'],
        'mono-num': ['"Barlow Semi Condensed"', '"DIN Alternate"', 'monospace'],
      },
      borderRadius: {
        pill: '9999px',
        'card-sm': '14px',
        card: '16px',
        'card-lg': '24px',
      },
      boxShadow: {
        subtle: '0 1px 3px rgba(0, 0, 0, 0.05), 0 10px 24px -8px rgba(15, 23, 42, 0.04)',
        card: '0 1px 3px rgba(0, 0, 0, 0.05), 0 10px 24px -8px rgba(15, 23, 42, 0.04)',
        'card-hover': '0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 20px 32px -8px rgba(15, 23, 42, 0.08)',
        elevated: '0 20px 32px -8px rgba(15, 23, 42, 0.08), 0 1px 3px rgba(0, 0, 0, 0.04)',
        floating: '0 12px 28px rgba(15, 23, 42, 0.12), 0 2px 6px rgba(15, 23, 42, 0.04)',
        'btn-primary': '0 4px 14px rgba(0, 117, 225, 0.25)',
        'btn-primary-hover': '0 8px 20px rgba(0, 117, 225, 0.35)',
        'glow-blue': '0 0 24px rgba(0, 117, 225, 0.35)',
        'glow-emerald': '0 0 24px rgba(16, 185, 129, 0.35)',
      },
      backgroundImage: {
        'hero-aurora': 'linear-gradient(135deg, #0B132B 0%, #1C2541 45%, #064E3B 100%)',
        'fintech-action': 'linear-gradient(135deg, #0075E1 0%, #10B981 50%, #F59E0B 100%)',
        'fintech-gradient': 'linear-gradient(135deg, #0075E1 0%, #10B981 50%, #F59E0B 100%)',
        'btn-hover': 'linear-gradient(95deg, #0075E1 -20%, #10B981 130%)',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        'float-slow': {
          '0%, 100%': { transform: 'translateY(0px) rotate(0deg)' },
          '50%': { transform: 'translateY(-14px) rotate(1.5deg)' },
        },
        'float-delayed': {
          '0%, 100%': { transform: 'translateY(0px) rotate(0deg)' },
          '50%': { transform: 'translateY(12px) rotate(-1.5deg)' },
        },
        blob: {
          '0%': { transform: 'translate(0px, 0px) scale(1)' },
          '33%': { transform: 'translate(30px, -45px) scale(1.14)' },
          '66%': { transform: 'translate(-25px, 25px) scale(0.92)' },
          '100%': { transform: 'translate(0px, 0px) scale(1)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        'pulse-subtle': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.85' },
        },
        marquee: {
          '0%': { transform: 'translateX(0%)' },
          '100%': { transform: 'translateX(-50%)' },
        },
        'marquee-reverse': {
          '0%': { transform: 'translateX(-50%)' },
          '100%': { transform: 'translateX(0%)' },
        },
      },
      animation: {
        float: 'float 5s ease-in-out infinite',
        'float-slow': 'float-slow 6s ease-in-out infinite',
        'float-delayed': 'float-delayed 7s ease-in-out infinite 1.5s',
        blob: 'blob 9s infinite cubic-bezier(0.4, 0, 0.2, 1)',
        'blob-delayed': 'blob 12s infinite 3s cubic-bezier(0.4, 0, 0.2, 1)',
        'blob-slow': 'blob 15s infinite 6s cubic-bezier(0.4, 0, 0.2, 1)',
        shimmer: 'shimmer 1.8s ease-in-out infinite',
        'pulse-subtle': 'pulse-subtle 3s ease-in-out infinite',
        marquee: 'marquee 32s linear infinite',
        'marquee-reverse': 'marquee-reverse 32s linear infinite',
      },
    },
  },
  plugins: [],
}
