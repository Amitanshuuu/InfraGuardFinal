import colors from 'tailwindcss/colors.js';
import defaultTheme from 'tailwindcss/defaultTheme.js';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: colors.sky[500],
          foreground: colors.white,
          light: colors.sky[400],
          dark: colors.sky[600]
        },
        surface: {
          DEFAULT: colors.slate[950],
          muted: colors.slate[900],
          subtle: colors.slate[800]
        },
        accent: colors.blueGray ?? colors.slate
      },
      fontFamily: {
        sans: ['Inter', ...defaultTheme.fontFamily.sans]
      },
      borderRadius: {
        xl: '1rem',
        '2xl': '1.5rem'
      },
      boxShadow: {
        soft: '0 20px 45px -20px rgba(15, 23, 42, 0.45)',
        glow: '0 10px 30px -15px rgba(56, 189, 248, 0.45)'
      }
    }
  },
  plugins: []
};
