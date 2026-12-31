import { useEffect, useRef } from "react";
import { useTheme } from "../../context/ThemeContext";
import { animateEclipse } from "./eclipseTransition";
import "./themeToggle.css";

export default function ThemeToggleButton() {
  const { isDark, toggleTheme } = useTheme();
  const sun = useRef(null);
  const previous = useRef(isDark);

  useEffect(() => {
    if (previous.current === isDark) return;
    previous.current = isDark;
    return animateEclipse(sun.current, isDark);
  }, [isDark]);

  return (
    <button
      className="eclipse-switch"
      type="button"
      role="switch"
      aria-label="Dark mode"
      aria-checked={isDark}
      title={`Switch to ${isDark ? "Light" : "Dark"} mode`}
      onClick={toggleTheme}
    >
      <span className="eclipse-track" aria-hidden="true">
        <svg className="eclipse-stars" viewBox="0 0 85 40" fill="currentColor">
          <path d="M16 9l.9 4.1L21 14l-4.1.9L16 19l-.9-4.1L11 14l4.1-.9zM35 20l.7 3.3L39 24l-3.3.7L35 28l-.7-3.3L31 24l3.3-.7z" />
          <circle cx="25" cy="28" r="1" />
          <circle cx="43" cy="11" r=".9" />
          <circle cx="30" cy="8" r=".65" />
          <circle cx="10" cy="23" r=".65" />
          <circle cx="26" cy="17" r=".65" />
          <circle cx="45" cy="30" r=".55" />
        </svg>
        <span className="eclipse-sun" ref={sun} />
        <span className="eclipse-moon" />
      </span>
    </button>
  );
}
