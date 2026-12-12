/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        tn: {
          green: '#0f766e',
          emerald: '#059669',
          navy: '#0f172a',
          gold: '#d97706',
        },
      },
    },
  },
  plugins: [],
};

