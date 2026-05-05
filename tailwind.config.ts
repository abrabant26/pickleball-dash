import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        rally: {
          teal:       '#1c3d4a',
          'teal-mid': '#2a5668',
          sage:       '#c8dcc8',
          'sage-dark':'#a8c4a8',
          cream:      '#f0ebe0',
          'cream-mid':'#e4ddd0',
          'cream-dark':'#d4cdc0',
        },
        court: {
          top:    '#1e3a5f',
          bottom: '#4a1942',
        },
      },
      fontFamily: {
        serif: ['var(--font-playfair)', 'Georgia', 'serif'],
        sans:  ['var(--font-inter)', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}

export default config
