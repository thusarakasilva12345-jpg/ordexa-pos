import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  safelist: [
    // Safelist all gradient classes used in themes
    'from-amber-900', 'via-amber-800', 'to-amber-900', 'from-amber-800/50', 'from-amber-600', 'to-orange-600', 'from-amber-400',
    'from-blue-900', 'via-blue-800', 'to-blue-900', 'from-blue-800/50', 'from-blue-600', 'to-cyan-600', 'from-blue-400',
    'from-green-900', 'via-green-800', 'to-green-900', 'from-green-800/50', 'from-green-600', 'to-emerald-600', 'from-green-400',
    'from-purple-900', 'via-purple-800', 'to-purple-900', 'from-purple-800/50', 'from-purple-600', 'to-fuchsia-600', 'from-purple-400',
    'from-orange-900', 'via-orange-800', 'to-red-900', 'from-orange-800/50', 'from-orange-600', 'to-red-600', 'from-orange-400',
    'from-slate-900', 'via-slate-800', 'to-slate-900', 'from-slate-800/50', 'from-slate-600', 'to-gray-600', 'from-slate-400',
    'from-pink-900', 'via-pink-800', 'to-rose-900', 'from-pink-800/50', 'from-pink-600', 'to-rose-600', 'from-pink-400',
    'from-emerald-900', 'via-teal-800', 'to-emerald-900', 'from-emerald-800/50', 'from-emerald-600', 'to-teal-600', 'from-emerald-400',
    'from-violet-900', 'via-violet-800', 'to-purple-900', 'from-violet-800/50', 'from-violet-600', 'to-purple-600', 'from-violet-400',
    'from-red-900', 'via-rose-900', 'to-red-900', 'from-red-800/50', 'from-red-600', 'to-rose-600', 'from-red-400',
    'from-indigo-900', 'via-blue-900', 'to-indigo-900', 'from-indigo-800/50', 'from-indigo-600', 'to-blue-600', 'from-indigo-400',
    'from-yellow-900', 'via-amber-900', 'to-yellow-900', 'from-yellow-800/50', 'from-yellow-600', 'to-amber-600', 'from-yellow-400',
  ],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        success: {
          DEFAULT: "hsl(var(--success))",
          foreground: "hsl(var(--success-foreground))",
        },
        warning: {
          DEFAULT: "hsl(var(--warning))",
          foreground: "hsl(var(--warning-foreground))",
        },
        error: {
          DEFAULT: "hsl(var(--error))",
          foreground: "hsl(var(--error-foreground))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
      },
      boxShadow: {
        soft: "var(--shadow-soft)",
        medium: "var(--shadow-medium)",
      },
      backgroundImage: {
        "gradient-warm": "var(--gradient-warm)",
        "gradient-subtle": "var(--gradient-subtle)",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: {
            height: "0",
          },
          to: {
            height: "var(--radix-accordion-content-height)",
          },
        },
        "accordion-up": {
          from: {
            height: "var(--radix-accordion-content-height)",
          },
          to: {
            height: "0",
          },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
