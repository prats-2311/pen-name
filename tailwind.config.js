/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ground: '#F7F6F2',
        surface: '#FFFFFF',
        ink: '#161B22',
        'ink-2': '#424A53',
        'ink-3': '#57606A',
        line: '#DDDAD0',
        'line-strong': '#767B82',
        vault: '#1E40AF',
        'vault-dark': '#172554',
        'vault-tint': '#E8EEF9',
        'vault-ink': '#1E3A8A',
        covered: '#156150',
        'covered-tint': '#E2F0EC',
        'covered-ink': '#0F493C',
        'person-cover': '#3B4963',
        'person-tint': '#ECEFF5',
        'caution-tint': '#FDF1DA',
        'caution-ink': '#6E4300',
        blocked: '#B42318',
        'blocked-tint': '#FBEAE8',
        'blocked-ink': '#8E1B12',
        'neutral-tint': '#ECEAE3',
      },
      borderRadius: {
        control: '14px',
        panel: '20px',
      },
      fontFamily: {
        sans: ['"Atkinson Hyperlegible Next"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        landing: '0 30px 60px -30px rgba(22, 27, 34, 0.22)',
      },
    },
  },
  plugins: [],
};
