/**
 * Tailwind for the barcode screens ONLY (copied from Mahalashmi so every class renders the same).
 *  - content is limited to src/barcode, so no other page's CSS is generated;
 *  - important: '.bc' prefixes every rule, so nothing leaks into the rest of SCOPE;
 *  - preflight is off (SCOPE has its own base styles); src/barcode/barcode.css adds a small scoped reset instead.
 */
module.exports = {
  content: ['./src/barcode/**/*.{ts,tsx}'],
  important: '.bc.bc.bc', // tripled so these utilities beat the admin's own .dpos input rules (the scan box sits inside .dpos)
  corePlugins: { preflight: false },
  theme: {
    extend: {
      colors: {
        bgMain: '#FAFAFA',
        cardBg: '#FFFFFF',
        brand: { black: '#0A0A0A', dark: '#141414', gold: '#242424', goldHover: '#111111', goldLight: '#F3F3F3', goldBorder: '#D4D4D4' },
        gold: { DEFAULT: '#242424', dark: '#111111', light: '#F3F3F3', border: '#D4D4D4' },
        maroon: { DEFAULT: '#242424', dark: '#0A0A0A', light: '#F3F3F3' },
        forestDark: '#111111',
        sage: '#9a9a9a',
        sageDark: '#444444',
        textMain: '#111111',
        textMuted: '#6B7280',
        borderLight: '#E5E7EB',
      },
      fontFamily: {
        sans: ['Poppins', 'system-ui', '-apple-system', 'sans-serif'],
        dmsans: ['Poppins', 'sans-serif'],
        'dm-sans': ['Poppins', 'sans-serif'],
        outfit: ['Poppins', 'sans-serif'],
        brand: ['Poppins', 'serif'],
        headline: ['Poppins', 'sans-serif'],
      },
      boxShadow: { soft: '0 1px 3px rgba(0,0,0,0.05)', gold: '0 4px 20px -2px rgba(28, 40, 79, 0.25)' },
      borderRadius: { card: '12px', btn: '10px', input: '10px', table: '12px' },
      animation: { float: 'float 4s ease-in-out infinite', floatDelay: 'float 4s ease-in-out 1.5s infinite', slideUp: 'slideUp 0.6s ease forwards', fadeIn: 'fadeIn 0.5s ease forwards' },
      keyframes: {
        float: { '0%, 100%': { transform: 'translateY(0px)' }, '50%': { transform: 'translateY(-10px)' } },
        slideUp: { from: { opacity: '0', transform: 'translateY(30px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
        fadeIn: { from: { opacity: '0' }, to: { opacity: '1' } },
      },
    },
  },
  plugins: [],
}
