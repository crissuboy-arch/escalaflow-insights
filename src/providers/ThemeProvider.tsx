import { createContext, useContext, useEffect, type ReactNode } from "react";

// ScalaFlow is dark-first by design (see styles.css: dark is the documented
// DEFAULT, light is explicitly "rare"). Many components hardcode dark
// literals (bg-[#060d1a], text-slate-*, etc.) instead of theme tokens, so
// they never adapted to the light palette in the first place. The old
// light/dark toggle let a user land on `theme: "light"` (one stray click
// on the header icon or the Settings page was enough) and get stuck there
// via localStorage — light-theme tokens (dark foreground text) rendering
// on top of those hardcoded-dark panels, i.e. unreadable dark-on-dark text
// everywhere. Dark is now the only theme so that state is unreachable.
type Theme = "dark";
const Ctx = createContext<{ theme: Theme }>({ theme: "dark" });

export function ThemeProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.classList.add("dark");
    try {
      localStorage.removeItem("theme");
    } catch {
      /* ignore */
    }
  }, []);

  return <Ctx.Provider value={{ theme: "dark" }}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);
