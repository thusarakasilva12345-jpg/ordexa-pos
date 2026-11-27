import { createContext, useContext, useState, useEffect, ReactNode } from "react";

export const themeCategories = [
  {
    name: "Dark Themes",
    themes: [
      { value: "coffee-shop", label: "☕ Coffee Shop", color: "#8B4513" },
      { value: "ocean-blue", label: "🌊 Ocean Blue", color: "#0ea5e9" },
      { value: "forest-green", label: "🌲 Forest Green", color: "#22c55e" },
      { value: "royal-purple", label: "👑 Royal Purple", color: "#a855f7" },
      { value: "sunset-orange", label: "🌅 Sunset Orange", color: "#f97316" },
      { value: "midnight-black", label: "🌙 Midnight Black", color: "#3b82f6" },
      { value: "cherry-blossom", label: "🌸 Cherry Blossom", color: "#ec4899" },
      { value: "emerald-mint", label: "💎 Emerald Mint", color: "#14b8a6" },
      { value: "lavender-dream", label: "💜 Lavender Dream", color: "#a78bfa" },
      { value: "wine-red", label: "🍷 Wine Red", color: "#991b1b" },
      { value: "navy-professional", label: "⚓ Navy Professional", color: "#1e3a5f" },
      { value: "luxury-gold", label: "✨ Luxury Gold", color: "#d4af37" },
      { value: "dark-professional", label: "🌙 Dark Professional", color: "#64748b" },
    ],
  },
  {
    name: "Light Themes",
    themes: [
      { value: "sky-blue", label: "☁️ Sky Blue", color: "#87CEEB" },
      { value: "fresh-lime", label: "🍋 Fresh Lime", color: "#84cc16" },
      { value: "coral-sunset", label: "🪸 Coral Sunset", color: "#ff6b6b" },
      { value: "cool-mint", label: "🍃 Cool Mint", color: "#98d8c8" },
      { value: "peach-glow", label: "🍑 Peach Glow", color: "#ffb997" },
      { value: "light-lavender", label: "🦋 Light Lavender", color: "#c9b8e8" },
      { value: "bright-sunshine", label: "☀️ Bright Sunshine", color: "#ffd93d" },
      { value: "bubblegum-pink", label: "🎀 Bubblegum Pink", color: "#ff69b4" },
      { value: "aqua-marine", label: "🐠 Aqua Marine", color: "#7fcdcd" },
      { value: "sage-green", label: "🌿 Sage Green", color: "#9caf88" },
      { value: "modern-slate", label: "🎨 Modern Slate", color: "#708090" },
    ],
  },
  {
    name: "Modern & Trendy",
    themes: [
      { value: "neon-nights", label: "⚡ Neon Nights", color: "#ff00ff" },
      { value: "cyberpunk", label: "🤖 Cyberpunk", color: "#00ff9f" },
      { value: "cotton-candy", label: "🍭 Cotton Candy", color: "#ffb7c5" },
      { value: "vibrant-sunset", label: "🌇 Vibrant Sunset", color: "#ff6b35" },
      { value: "aurora-borealis", label: "🌌 Aurora Borealis", color: "#00d4aa" },
      { value: "tropical-paradise", label: "🏝️ Tropical Paradise", color: "#00bcd4" },
      { value: "midnight-blue", label: "🌃 Midnight Blue", color: "#191970" },
      { value: "mixed-berry", label: "🫐 Mixed Berry", color: "#8b5cf6" },
      { value: "fire-flame", label: "🔥 Fire & Flame", color: "#ff4500" },
      { value: "ocean-depth", label: "🌊 Ocean Depth", color: "#006994" },
      { value: "matrix-green", label: "💚 Matrix Green", color: "#00ff00" },
      { value: "sakura-bloom", label: "🌸 Sakura Bloom", color: "#ffb7c5" },
      { value: "deep-space", label: "🚀 Deep Space", color: "#2d1b4e" },
      { value: "arctic-ice", label: "❄️ Arctic Ice", color: "#a5f3fc" },
      { value: "autumn-leaves", label: "🍂 Autumn Leaves", color: "#d2691e" },
      { value: "midnight-purple", label: "🌙 Midnight Purple", color: "#4c1d95" },
      { value: "emerald-forest", label: "🌲 Emerald Forest", color: "#065f46" },
      { value: "rose-gold", label: "🌹 Rose Gold", color: "#b76e79" },
    ],
  },
];


export interface ThemeColors {
  primary: string;
  primaryDark: string;
  secondary: string;
  gradient: string;
  gradientCSS: string;
}

export interface Theme {
  value: string;
  label: string;
  color: string;
  name: string;
  isDark: boolean;
  colors: ThemeColors;
}

const createTheme = (value: string, label: string, color: string, isDark: boolean = false): Theme => {
  return {
    value,
    label,
    color,
    name: label,
    isDark,
    colors: {
      primary: color,
      primaryDark: `text-[${color}]`,
      secondary: "bg-gray-800",
      gradient: `from-[${color}] to-[${color}]/80`,
      gradientCSS: `linear-gradient(to right, ${color}, ${color}cc)`,
    }
  };
};

export const themes: Theme[] = themeCategories.flatMap((category) =>
  category.themes.map(t => createTheme(t.value, t.label, t.color, category.name === "Dark Themes" || category.name === "Modern & Trendy"))
);

interface ThemeContextType {
  theme: string;
  currentTheme: Theme;
  setTheme: (theme: string) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const [theme, setTheme] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("pos-theme") || "midnight-black";
    }
    return "midnight-black";
  });

  // Ensure we always have a valid currentTheme
  const currentTheme = themes.find(t => t.value === theme) || themes[0];

  if (!currentTheme) {
    console.error('CRITICAL: No themes found! Theme categories:', themeCategories);
  } else {
    console.log('ThemeContext: currentTheme loaded:', currentTheme.name, 'value:', currentTheme.value);
  }

  useEffect(() => {
    const root = document.documentElement;
    root.removeAttribute("data-theme");
    root.classList.remove("dark");

    if (theme !== "default") {
      root.setAttribute("data-theme", theme);
    }

    localStorage.setItem("pos-theme", theme);
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, currentTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
};

