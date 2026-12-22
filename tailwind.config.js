export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        momo: {
          50: '#ECFBF5',
          100: '#D1F5E7',
          200: '#A5EAD1',
          300: '#6CD9B4',
          400: '#34C496',
          500: '#16B586',
          600: '#0E9B71',
          700: '#0B7C5B',
          800: '#0B624A',
          900: '#09503D',
          950: '#063327',
        },
      },
      fontFamily: {
        sans: [
          '"PingFang SC"',
          '"Apple SD Gothic Neo"',
          '"Malgun Gothic"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
        kr: [
          '"Apple SD Gothic Neo"',
          '"Malgun Gothic"',
          '"Noto Sans KR"',
          '"PingFang SC"',
          '"Microsoft YaHei"',
          'sans-serif',
        ],
      },
      boxShadow: {
        card: '0 2px 12px rgba(15, 23, 42, 0.04)',
        cardHover: '0 6px 20px rgba(15, 23, 42, 0.07)',
        nav: '0 -2px 14px rgba(15, 23, 42, 0.05)',
      },
    },
  },
  plugins: [],
}
