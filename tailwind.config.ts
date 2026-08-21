import type { Config } from 'tailwindcss';

/**
 * [gatezero] design tokens — Terminal CLI aesthetic.
 * Phosphor-monitor palette, monospace supremacy, zero radius.
 * Centralized here so every component shares one source of truth.
 */
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Phosphor palette
        bg: '#0a0a0a',          // primary background
        panel: '#0f0f0f',       // secondary background (panes)
        card: '#121212',        // card/window fill
        fg: '#33ff00',          // primary neon green
        fgdim: '#66cc66',       // softened green for body copy (readability)
        amber: '#ffb000',       // secondary / warnings
        muted: '#1f521f',       // dimmed green (borders, inactive)
        red: '#ff3333',         // errors
        black: '#000000',
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      borderRadius: {
        none: '0px',
        DEFAULT: '0px',
        sm: '0px',
        md: '0px',
        lg: '0px',
        xl: '0px',
        full: '9999px',
      },
      boxShadow: {
        glow: '0 0 5px rgba(51,255,0,0.5)',
        'glow-amber': '0 0 5px rgba(255,176,0,0.5)',
        'glow-red': '0 0 5px rgba(255,51,51,0.5)',
      },
      textShadow: {
        glow: '0 0 5px rgba(51, 255, 0, 0.45)',
        'glow-strong': '0 0 8px rgba(51, 255, 0, 0.7)',
        amber: '0 0 5px rgba(255, 176, 0, 0.45)',
        red: '0 0 5px rgba(255, 51, 51, 0.45)',
      },
      keyframes: {
        blink: {
          '0%, 49%': { opacity: '1' },
          '50%, 100%': { opacity: '0' },
        },
        'blink-fast': {
          '0%, 50%': { opacity: '1' },
          '50.01%, 100%': { opacity: '0' },
        },
        glitch: {
          '0%, 100%': { transform: 'translate(0, 0)' },
          '20%': { transform: 'translate(-1px, 1px)' },
          '40%': { transform: 'translate(1px, -1px)' },
          '60%': { transform: 'translate(-1px, -1px)' },
          '80%': { transform: 'translate(1px, 1px)' },
        },
        flicker: {
          '0%, 100%': { opacity: '1' },
          '92%': { opacity: '1' },
          '93%': { opacity: '0.6' },
          '94%': { opacity: '1' },
          '97%': { opacity: '0.8' },
          '98%': { opacity: '1' },
        },
        scan: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(100vh)' },
        },
        'pulse-bar': {
          '0%, 100%': { opacity: '0.35' },
          '50%': { opacity: '0.8' },
        },
        'slide-in-right': {
          '0%': { transform: 'translateX(100%)', opacity: '0' },
          '100%': { transform: 'translateX(0)', opacity: '1' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'pop-in': {
          '0%': { transform: 'scale(0.96)', opacity: '0' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
      },
      animation: {
        blink: 'blink 1.1s steps(1) infinite',
        'blink-fast': 'blink-fast 0.55s steps(1) infinite',
        glitch: 'glitch 0.4s steps(2) infinite',
        flicker: 'flicker 6s linear infinite',
        scan: 'scan 8s linear infinite',
        'pulse-bar': 'pulse-bar 1.4s ease-in-out infinite',
        'slide-in-right': 'slide-in-right 0.25s ease-out',
        'fade-in': 'fade-in 0.3s ease-out',
        'pop-in': 'pop-in 0.2s ease-out',
      },
    },
  },
  plugins: [
    function ({ addUtilities }: { addUtilities: any }) {
      addUtilities({
        '.text-glow': { textShadow: '0 0 5px rgba(51,255,0,0.45)' },
        '.text-glow-strong': { textShadow: '0 0 8px rgba(51,255,0,0.7)' },
        '.text-glow-amber': { textShadow: '0 0 5px rgba(255,176,0,0.45)' },
        '.text-glow-red': { textShadow: '0 0 5px rgba(255,51,51,0.45)' },
        '.crt-scanlines': {
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(0,0,0,0.22) 0px, rgba(0,0,0,0.22) 1px, transparent 1px, transparent 3px)',
        },
        '.crt-vignette': {
          backgroundImage:
            'radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.55) 100%)',
        },
        '.no-scrollbar': {
          scrollbarWidth: 'none',
          '&::-webkit-scrollbar': { display: 'none' },
        },
      });
    },
  ],
};
export default config;
