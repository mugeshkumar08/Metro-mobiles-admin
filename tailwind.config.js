/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F8FAFC',
        surface: '#FFFFFF',
        stroke: '#E2E8F0',
        hairline: '#CBD5E1',
        ink: '#0F172A',
        muted: '#64748B',
        brand: {
          DEFAULT: '#2563EB',
          deep: '#1E40AF',
          tint: '#EFF6FF',
        },
        success: {
          DEFAULT: '#16A34A',
          soft: '#F0FDF4',
        },
        danger: {
          DEFAULT: '#DC2626',
          soft: '#FEF2F2',
        },
        warning: {
          DEFAULT: '#D97706',
        },
        hero: {
          start: '#1E3A8A',
          mid: '#1D4ED8',
          end: '#2563EB',
        },
      },
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          'ui-sans-serif',
          'system-ui',
          'sans-serif',
        ],
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(15 23 42 / 0.05), 0 2px 8px -2px rgb(15 23 42 / 0.08)',
        lift: '0 22px 55px -18px rgb(15 23 42 / 0.16), 0 12px 28px -12px rgb(37 99 235 / 0.08)',
        'lift-sm': '0 14px 34px -12px rgb(15 23 42 / 0.12), 0 6px 16px -8px rgb(15 23 42 / 0.06)',
        glow: '0 0 0 1px rgb(37 99 235 / 0.08), 0 10px 36px -8px rgb(37 99 235 / 0.35)',
      },
    },
  },
}
