import { Link } from "react-router-dom";
import logoFull from "../../assets/logos/logo.png";
import { useTheme } from "../../context/ThemeContext";

const footerLinks = {
  PRODUCT: ["AI Features", "Pricing", "Enterprise"],
  SUPPORT: ["Help Center", "API Docs", "Community"],
  COMPANY: ["About Us", "Blog", "Careers"],
};

export default function Footer() {
  const { isDark } = useTheme();

  return (
    <footer
      style={{
        background: isDark ? "#020617" : "#fff",
        padding: "60px 48px 32px",
        borderTop: isDark
          ? "1px solid rgba(255,255,255,0.05)"
          : "1px solid #ece8f5",
        transition: "background 0.3s ease, border-color 0.3s ease",
      }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "2fr 1fr 1fr 1fr",
          gap: "40px",
          marginBottom: "48px",
        }}
      >
        <div>
          <Link to="/" style={{ display: "inline-block", marginLeft: "-20px" }}>
            <img
              src={logoFull}
              alt="FStudy"
              style={{
                height: "56px",
                marginBottom: "16px",
                objectFit: "contain",
                filter: isDark ? "invert(1) hue-rotate(180deg) brightness(1.35)" : "none",
                transition: "filter 0.3s ease",
              }}
            />
          </Link>
          <p
            style={{
              fontSize: "13px",
              color: isDark ? "#94a3b8" : "#6b6880",
              lineHeight: "1.7",
              margin: "0 0 24px",
            }}
          >
            The leading AI document management
            <br />
            platform for the modern student.
          </p>
        </div>

        {Object.entries(footerLinks).map(([group, links]) => (
          <div key={group}>
            <div
              style={{
                fontSize: "14.5px",
                fontWeight: "800",
                color: isDark ? "#f8fafc" : "#1a1637",
                letterSpacing: "1px",
                textTransform: "uppercase",
                marginBottom: "24px",
              }}
            >
              {group}
            </div>
            <div
              style={{ display: "flex", flexDirection: "column", gap: "16px" }}
            >
              {links.map((link) => (
                <a
                  key={link}
                  href="#"
                  style={{
                    fontSize: "13px",
                    color: isDark ? "#94a3b8" : "#474554",
                    textDecoration: "none",
                    transition: "color 0.2s ease",
                  }}
                  onMouseEnter={(e) =>
                    (e.target.style.color = isDark ? "#818cf8" : "#5046e5")
                  }
                  onMouseLeave={(e) =>
                    (e.target.style.color = isDark ? "#94a3b8" : "#474554")
                  }
                >
                  {link}
                </a>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          paddingTop: "24px",
          borderTop: isDark
            ? "1px solid rgba(255,255,255,0.05)"
            : "1px solid #ece8f5",
          fontSize: "12.5px",
          color: isDark ? "#64748b" : "#6b6880",
        }}
      >
        <span>© 2026 FSTUDY. All rights reserved.</span>
        <div style={{ display: "flex", gap: "32px" }}>
          {["Terms", "Privacy", "Security"].map((l) => (
            <a
              key={l}
              href="#"
              style={{
                color: isDark ? "#64748b" : "#6b6880",
                textDecoration: "none",
                transition: "color 0.2s ease",
              }}
              onMouseEnter={(e) =>
                (e.target.style.color = isDark ? "#818cf8" : "#5046e5")
              }
              onMouseLeave={(e) =>
                (e.target.style.color = isDark ? "#64748b" : "#6b6880")
              }
            >
              {l}
            </a>
          ))}
        </div>
      </div>
    </footer>
  );
}
