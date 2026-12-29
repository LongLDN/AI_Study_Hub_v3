import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import logoFull from "../../assets/logos/logo.png";
import { useTheme } from "../../context/ThemeContext";

const NAV_LINKS = [
  { label: "Features", path: "/features" },
  { label: "Guide", path: "/guide" },
  { label: "Pricing", path: "/pricing" },
];

export default function Navbar() {
  const location = useLocation();
  const { isDark, toggleTheme } = useTheme();

  const activeLabel =
    NAV_LINKS.find((l) => l.path === location.pathname)?.label ?? null;

  const [hovered, setHovered] = useState(null);

  return (
    <nav className="public-nav"
      style={{
        position: "sticky",
        top: 0,
        zIndex: 50,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "0 48px",
        height: "68px",
        background: isDark ? "rgba(2, 6, 23, 0.85)" : "rgba(255, 255, 255, 0.9)",
        backdropFilter: "blur(14px)",
        borderBottom: isDark
          ? "1px solid rgba(255,255,255,0.08)"
          : "1px solid rgba(99,82,229,0.08)",
        transition: "background 0.3s ease, border-color 0.3s ease",
      }}
    >
      {/* Logo */}
      <Link to="/" style={{ textDecoration: "none" }}>
        <img
          src={logoFull}
          alt="FStudy"
          style={{
            height: "52px",
            objectFit: "contain",
            filter: isDark ? "invert(1) hue-rotate(180deg) brightness(1.35)" : "none",
            mixBlendMode: isDark ? "screen" : "normal",
            transition: "transform 0.2s ease",
            transform: hovered === "logo" ? "scale(1.03)" : "scale(1)",
          }}
          onMouseEnter={() => setHovered("logo")}
          onMouseLeave={() => setHovered(null)}
        />
      </Link>

      {/* Navigation Text Links (Centered) */}
      <div
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          gap: "12px",
        }}
      >
        {NAV_LINKS.map(({ label, path }) => {
          const isActive = activeLabel === label;
          const isHovered = hovered === `nav_${label}`;

          return (
            <Link
              key={label}
              to={path}
              style={{
                position: "relative",
                padding: "8px 18px",
                border: "none",
                background: isHovered
                  ? isDark
                    ? "rgba(255, 255, 255, 0.05)"
                    : "rgba(99, 82, 229, 0.05)"
                  : "transparent",
                borderRadius: "10px",
                cursor: "pointer",
                fontSize: "13px",
                fontWeight: isActive ? "700" : "500",
                color: isDark
                  ? isActive || isHovered
                    ? "#818cf8"
                    : "#94a3b8"
                  : isActive || isHovered
                  ? "#5046e5"
                  : "#474554",
                borderBottom: isActive
                  ? isDark
                    ? "2px solid #818cf8"
                    : "2px solid #5046e5"
                  : "2px solid transparent",
                boxShadow: isActive
                  ? isDark
                    ? "0 4px 12px rgba(129, 140, 248, 0.3)"
                    : "0 4px 12px rgba(80, 70, 229, 0.2)"
                  : "none",
                textDecoration: "none",
                display: "inline-block",
                transition: "all 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
                transform: isHovered ? "translateY(-2px)" : "translateY(0)",
              }}
              onMouseEnter={() => setHovered(`nav_${label}`)}
              onMouseLeave={() => setHovered(null)}
            >
              {label}
            </Link>
          );
        })}
      </div>

      {/* Action Buttons */}
      <div className="public-actions" style={{ display: "flex", alignItems: "center", gap: "14px" }}>
        {/* Nút bấm chuyển Dark / Light Mode */}
        <button
          onClick={toggleTheme}
          aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            padding: "8px 18px",
            borderRadius: "99px",
            border: isDark
              ? hovered === "themeToggle"
                ? "1px solid rgba(129, 140, 248, 0.6)"
                : "1px solid rgba(255,255,255,0.18)"
              : hovered === "themeToggle"
              ? "1px solid rgba(99, 82, 229, 0.5)"
              : "1px solid rgba(99,82,229,0.25)",
            background: isDark
              ? hovered === "themeToggle"
                ? "rgba(129, 140, 248, 0.15)"
                : "rgba(255, 255, 255, 0.08)"
              : hovered === "themeToggle"
              ? "rgba(99, 82, 229, 0.12)"
              : "rgba(99, 82, 229, 0.06)",
            color: isDark ? "#f8fafc" : "#1e1b4b",
            fontSize: "12.5px",
            fontWeight: "600",
            cursor: "pointer",
            backdropFilter: "blur(8px)",
            transition: "all 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
            transform: hovered === "themeToggle" ? "translateY(-2px) scale(1.04)" : "scale(1)",
            boxShadow: isDark
              ? hovered === "themeToggle"
                ? "0 4px 20px rgba(129, 140, 248, 0.35)"
                : "0 2px 10px rgba(0,0,0,0.3)"
              : hovered === "themeToggle"
              ? "0 4px 20px rgba(245, 158, 11, 0.35)"
              : "0 2px 10px rgba(99,82,229,0.08)",
          }}
          onMouseEnter={() => setHovered("themeToggle")}
          onMouseLeave={() => setHovered(null)}
          title={`Switch to ${isDark ? "Light" : "Dark"} Mode`}
        >
          {isDark ? (
            <>
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#818cf8"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{
                  transition: "transform 0.3s ease",
                  transform: hovered === "themeToggle" ? "rotate(15deg)" : "rotate(0deg)",
                }}
              >
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
              <span>Dark Mode</span>
            </>
          ) : (
            <>
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#f59e0b"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{
                  transition: "transform 0.3s ease",
                  transform: hovered === "themeToggle" ? "rotate(20deg)" : "rotate(0deg)",
                }}
              >
                <circle cx="12" cy="12" r="5" />
                <line x1="12" y1="1" x2="12" y2="3" />
                <line x1="12" y1="21" x2="12" y2="23" />
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                <line x1="1" y1="12" x2="3" y2="12" />
                <line x1="21" y1="12" x2="23" y2="12" />
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
              </svg>
              <span>Light Mode</span>
            </>
          )}
        </button>

        {/* Nút Log in */}
        <Link
          to="/login"
          style={{
            padding: "10px 22px",
            borderRadius: "99px",
            border: isDark
              ? hovered === "login"
                ? "1.5px solid rgba(255,255,255,0.4)"
                : "1.5px solid rgba(255,255,255,0.18)"
              : hovered === "login"
              ? "1.5px solid #818cf8"
              : "1.5px solid #d4cdf5",
            background: isDark
              ? hovered === "login"
                ? "rgba(255, 255, 255, 0.12)"
                : "transparent"
              : hovered === "login"
              ? "rgba(80, 70, 229, 0.06)"
              : "transparent",
            fontSize: "13px",
            fontWeight: "600",
            color: isDark ? "#f8fafc" : "#5046e5",
            textDecoration: "none",
            transition: "all 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
            transform: hovered === "login" ? "translateY(-2px)" : "translateY(0)",
            boxShadow: hovered === "login" ? "0 4px 15px rgba(80, 70, 229, 0.15)" : "none",
          }}
          onMouseEnter={() => setHovered("login")}
          onMouseLeave={() => setHovered(null)}
        >
          Log in
        </Link>

        {/* Nút Get started */}
        <Link
          to="/register"
          style={{
            padding: "12px 28px",
            borderRadius: "99px",
            background: "linear-gradient(135deg, #6352e5 0%, #4c45e5 100%)",
            color: "#fff",
            fontSize: "13px",
            fontWeight: "600",
            textDecoration: "none",
            boxShadow: hovered === "cta"
              ? "0 8px 25px rgba(80,70,229,0.55)"
              : "0 4px 14px rgba(80,70,229,0.3)",
            transition: "all 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
            transform: hovered === "cta" ? "translateY(-2px) scale(1.04)" : "translateY(0) scale(1)",
          }}
          onMouseEnter={() => setHovered("cta")}
          onMouseLeave={() => setHovered(null)}
        >
          Get started
        </Link>
      </div>
    </nav>
  );
}
