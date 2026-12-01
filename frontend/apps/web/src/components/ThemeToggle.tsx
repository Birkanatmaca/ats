import { Moon, Sun } from "lucide-react";
import { useTheme } from "../lib/theme";

export function ThemeToggle({ className = "theme-toggle" }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const next = theme === "dark" ? "Açık" : "Koyu";
  return (
    <button type="button" className={className} onClick={toggleTheme} aria-label={`${next} temaya geç`} title={`${next} tema`}>
      {theme === "dark" ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
    </button>
  );
}
