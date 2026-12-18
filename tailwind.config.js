/** @type {import('tailwindcss').Config} */
// Design tokens live in src/styles.css. Tailwind is mapped onto them so utility
// classes cannot reintroduce bright colours, pill shapes or glow shadows.
const sage = {
  50: '#EEF2EF',
  100: '#DCE5DE',
  200: '#C3D2C7',
  300: '#A9BFAF',
  400: '#5E8A6C',
  500: '#3F6B4F',
  600: '#3F6B4F',
  700: '#34593F',
  800: '#2B4A34',
  900: '#1F3526',
};

module.exports = {
  content: [
    "./src/**/*.{html,ts}",
  ],
  theme: {
    borderRadius: {
      none: '0',
      sm: '6px',
      DEFAULT: '6px',
      md: '6px',
      lg: '6px',
      xl: '6px',
      '2xl': '6px',
      '3xl': '6px',
      // Only for avatars and spinners.
      full: '9999px',
    },
    boxShadow: {
      none: 'none',
      sm: 'none',
      DEFAULT: 'none',
      md: 'none',
      inner: 'none',
      lg: '0 8px 24px rgba(0, 0, 0, 0.08)',
      xl: '0 8px 24px rgba(0, 0, 0, 0.08)',
      '2xl': '0 8px 24px rgba(0, 0, 0, 0.08)',
    },
    extend: {
      colors: {
        primary: sage,
        green: sage,
        emerald: sage,
        secondary: {
          400: '#A08C5B',
          500: '#A08C5B',
          600: '#8A774B',
        },
        neutral: {
          50: '#F7F7F6',
          100: '#F0F0EE',
          200: '#E5E5E3',
          400: '#8A8A86',
          600: '#5F5F5C',
          800: '#2A2A2A',
          900: '#171717',
        }
      },
      fontFamily: {
        sans: ['DM Sans', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      spacing: {
        '1': '4px',
        '2': '8px',
        '4': '16px',
        '6': '24px',
        '8': '32px',
        '12': '48px',
        '16': '64px',
        '24': '96px',
        '32': '128px',
      }
    },
  },
  plugins: [],
}
