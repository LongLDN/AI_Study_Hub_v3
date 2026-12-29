import { NavLink, useLocation } from "react-router-dom";
import {
  ClipboardList, CreditCard, Files, GraduationCap, Layers, LayoutDashboard, Library,
  HardDrive, Bot, Settings2, ShieldCheck, Users,
} from "lucide-react";
import logoImg from "../../assets/logos/logo.png";
import logoIcon from "../../assets/logos/logo-icon.png";
import { useSidebarContext } from "../../hooks/useSidebar";
import { useTheme } from "../../context/ThemeContext";

const NAV_ITEMS = [
  { slug: "dashboard", label: "Home", icon: LayoutDashboard },
  { slug: "users", label: "User Management", icon: Users },
  { slug: "majors", label: "Major Management", icon: GraduationCap },
  { slug: "library", label: "Library Management", icon: Library },
  { slug: "practice-tests", label: "Practice Tests", icon: ClipboardList },
  { slug: "documents", label: "Document Management", icon: Files },
  { slug: "payments", label: "Payment", icon: CreditCard },
  { slug: "plans", label: "Plan Management", icon: Layers },
  { slug: "ai-config", label: "AI Config", icon: Bot },
  { slug: "storage", label: "Storage", icon: HardDrive },
  { slug: "settings", label: "Admin Settings", icon: Settings2 },
];

export default function AdminSidebar({ onDismiss }) {
  const { isDark } = useTheme();
  const location = useLocation();
  const sidebarCtx = useSidebarContext();
  const collapsed = !onDismiss && sidebarCtx.collapsed;
  const toggle = onDismiss || sidebarCtx.toggle;

  return (
    <aside
      style={{
        width: "100%",
        height: "100%",
        background: isDark ? "#090d16" : "#ffffff",
        borderRight: isDark ? "1px solid #1e293b" : "1px solid #f1eff5",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        transition: "background 0.3s ease, border-color 0.3s ease",
      }}
    >
      {/* Logo */}
      <div
        style={{
          padding: collapsed ? "10px 4px" : "10px 16px",
          height: "72px",
          flexShrink: 0,
          display: "flex",
          justifyContent: collapsed ? "center" : "flex-start",
        }}
      >
        <NavLink
          to="/admin/dashboard"
          onClick={onDismiss}
          aria-label="Go to Admin Dashboard"
          title="Home"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            textDecoration: "none",
            cursor: "pointer",
          }}
        >
          {collapsed ? (
            <img
              src={logoIcon}
              alt="F"
              style={{
                height: "48px",
                width: "48px",
                objectFit: "contain",
                filter: isDark ? "invert(1) hue-rotate(180deg) brightness(1.35)" : "none",
                mixBlendMode: isDark ? "screen" : "normal",
              }}
            />
          ) : (
            <img
              src={logoImg}
              alt="StudyHub"
              style={{
                height: "52px",
                objectFit: "contain",
                filter: isDark ? "invert(1) hue-rotate(180deg) brightness(1.35)" : "none",
                mixBlendMode: isDark ? "screen" : "normal",
              }}
            />
          )}
        </NavLink>
      </div>

      {/* Label + Toggle */}
      <div
        style={{
          padding: "12px 16px 8px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        {!collapsed && (
          <span
            style={{
              fontSize: "12px",
              fontWeight: "800",
              color: "var(--dark-accent, #6366f1)",
              letterSpacing: "1.5px",
              textTransform: "uppercase",
            }}
          >
            Admin
          </span>
        )}
        <button
          onClick={toggle}
          title={onDismiss ? "Close navigation" : collapsed ? "Expand sidebar" : "Collapse sidebar"}
          style={{
            background: "none",
            border: "none",
            cursor: "pointer",
            padding: "4px",
            borderRadius: "6px",
            color: "var(--dark-accent, #4f46e5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginLeft: collapsed ? "auto" : "0",
            marginRight: collapsed ? "auto" : "0",
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "var(--dark-selected, #ede9fe)")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "none")}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <line x1="9" y1="3" x2="9" y2="21" />
          </svg>
        </button>
      </div>

      {/* Nav */}
      <nav
        aria-label="Admin"
        style={{
          display: "flex",
          flexDirection: "column",
          overflowY: "auto",
          gap: "4px",
          padding: "0 10px 16px",
        }}
      >
        {NAV_ITEMS.map((item) => {
          const isActive =
            location.pathname === "/admin/" + item.slug ||
            location.pathname.startsWith("/admin/" + item.slug + "/");
          return (
            <NavLink
              key={item.slug}
              to={"/admin/" + item.slug}
              onClick={onDismiss}
              aria-label={item.label}
              title={collapsed ? item.label : undefined}
              className={() => (isActive ? "nav-active" : "nav-inactive")}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                padding: collapsed ? "10px" : "10px 12px",
                borderRadius: "8px",
                minHeight: "42px",
                textDecoration: "none",
                fontSize: "13.5px",
                fontWeight: "500",
                lineHeight: "1.25",
                transition: "all 0.2s ease",
                justifyContent: collapsed ? "center" : "flex-start",
                color: "var(--dark-copy, #474554)",
              }}
            >
              <span
                style={{
                  width: "19px",
                  height: "19px",
                  minWidth: "19px",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <item.icon size={18} strokeWidth={1.8} aria-hidden="true" />
              </span>
              {!collapsed && (
                <span
                  style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {item.label}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="admin-sidebar-role" title="Super Admin">
        <ShieldCheck size={18} />
        {!collapsed && <span>Super Admin</span>}
      </div>
    </aside>
  );
}
