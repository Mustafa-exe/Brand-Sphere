import type { Config } from 'tailwindcss'

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Foundation & Neutrals
        background: '#F8F7F4',
        surface: {
          DEFAULT: '#f9f9ff',
          dim: '#cddaf8',
          bright: '#f9f9ff',
          'container-lowest': '#ffffff',
          'container-low': '#f0f3ff',
          container: '#e8eeff',
          'container-high': '#dfe8ff',
          'container-highest': '#d6e3ff',
        },
        // Text colors
        ink: '#17243A',
        slate: '#4B5563',
        // Primary
        primary: {
          DEFAULT: '#2563EB',
          hover: '#1D4ED8',
          cobalt: '#004ac6',
        },
        // Status colors
        positive: {
          DEFAULT: '#059669',
          soft: '#10B981',
        },
        alert: '#DC2626',
        // Design system colors
        'on-surface': '#0e1c31',
        'on-surface-variant': '#434655',
        'inverse-surface': '#243147',
        'inverse-on-surface': '#ecf0ff',
        outline: '#737686',
        'outline-variant': '#c3c6d7',
        'surface-tint': '#0053db',
        'on-primary': '#ffffff',
        'primary-container': '#2563eb',
        'on-primary-container': '#eeefff',
        'inverse-primary': '#b4c5ff',
        secondary: {
          DEFAULT: '#555f6d',
          container: '#d6e0f1',
          'on-container': '#596372',
        },
        tertiary: {
          DEFAULT: '#006243',
          container: '#007d57',
          'on-container': '#bdffdc',
        },
        error: {
          DEFAULT: '#ba1a1a',
          container: '#ffdad6',
          'on-container': '#93000a',
        },
        // Borders
        border: {
          DEFAULT: '#E5E7EB',
          light: '#E2E8F0',
        },
      },
      fontFamily: {
        newsreader: ['Newsreader', 'serif'],
        inter: ['Inter', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      fontSize: {
        // Display
        'display-lg': ['48px', { lineHeight: '56px', letterSpacing: '-0.02em', fontWeight: '400' }],
        'display-lg-mobile': ['36px', { lineHeight: '44px', letterSpacing: '-0.01em', fontWeight: '400' }],
        // Headline
        'headline-lg': ['32px', { lineHeight: '40px', letterSpacing: '-0.015em', fontWeight: '400' }],
        'headline-md': ['24px', { lineHeight: '32px', letterSpacing: '-0.01em', fontWeight: '500' }],
        'headline-sm': ['20px', { lineHeight: '28px', fontWeight: '500' }],
        // Title
        'title-md': ['16px', { lineHeight: '24px', letterSpacing: '-0.01em', fontWeight: '600' }],
        'title-sm': ['14px', { lineHeight: '20px', fontWeight: '600' }],
        // Body
        'body-lg': ['16px', { lineHeight: '26px', fontWeight: '400' }],
        'body-md': ['14px', { lineHeight: '22px', fontWeight: '400' }],
        'body-sm': ['12px', { lineHeight: '18px', fontWeight: '400' }],
        // Label
        'label-md': ['12px', { lineHeight: '16px', letterSpacing: '0.02em', fontWeight: '500' }],
        'label-sm': ['11px', { lineHeight: '14px', letterSpacing: '0.04em', fontWeight: '400' }],
        // Data
        'data-metric': ['28px', { lineHeight: '32px', letterSpacing: '-0.03em', fontWeight: '600' }],
        'data-metric-mobile': ['22px', { lineHeight: '28px', letterSpacing: '-0.02em', fontWeight: '600' }],
      },
      borderRadius: {
        sm: '0.125rem',
        DEFAULT: '0.25rem',
        md: '0.375rem',
        lg: '0.5rem',
        xl: '0.75rem',
        control: '6px',
        card: '8px',
      },
      spacing: {
        'gutter': '1.25rem',
        'gutter-desktop': '1.5rem',
        'margin': '1rem',
        'margin-tablet': '2rem',
        'margin-desktop': '3rem',
      },
      boxShadow: {
        'editorial': '0 1px 3px rgba(23, 36, 58, 0.04), 0 8px 24px -4px rgba(23, 36, 58, 0.08)',
      },
    },
  },
  plugins: [],
} satisfies Config
