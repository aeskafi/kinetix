/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        kinetix: {
          bg: '#0b0e14',
          panel: '#111621',
          card: '#161c2a',
          border: '#222b3d',
          accent: '#3b82f6',
          emerald: '#10b981',
          amber: '#f59e0b',
          purple: '#8b5cf6',
        }
      },
      fontFamily: {
        sans: [
          'Inter',
          'Vazirmatn',
          'Noto Sans Arabic',
          'Noto Sans',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Roboto',
          'sans-serif',
        ],
        display: [
          'Inter Display',
          'Inter',
          'Vazirmatn',
          'Noto Sans Arabic',
          'system-ui',
          'sans-serif',
        ],
        persian: [
          'Vazirmatn',
          'Noto Sans Arabic',
          'Noto Naskh Arabic UI',
          'Tahoma',
          'sans-serif',
        ],
        mono: [
          'JetBrains Mono',
          'Fira Code',
          'Hack',
          'Cascadia Code',
          'SF Mono',
          'Consolas',
          'DejaVu Sans Mono',
          'Liberation Mono',
          'monospace',
        ],
      }
    },
  },
  plugins: [],
};
