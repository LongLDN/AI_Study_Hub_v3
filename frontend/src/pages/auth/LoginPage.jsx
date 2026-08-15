import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Navbar from "../../components/landing/Navbar";
import Footer from "../../components/landing/Footer";
import logoFull from "../../assets/logos/logo.png";
import { authService } from "../../services/authService";
import { useTheme } from "../../context/ThemeContext";

const EyeIcon = ({ open, isDark }) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke={isDark ? "#94a3b8" : "#9892ab"}
    strokeWidth="1.8"
  >
    {open ? (
      <>
        <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ) : (
      <>
        <path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a18.5 18.5 0 0 1 4.22-5.07M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 7 11 7a18.5 18.5 0 0 1-2.16 3.19" />
        <path d="M14.12 14.12A3 3 0 1 1 9.88 9.88" />
        <line x1="1" y1="1" x2="23" y2="23" />
      </>
    )}
  </svg>
);

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.69-2.26 1.1-3.71 1.1-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A10.99 10.99 0 0 0 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.14a6.6 6.6 0 0 1 0-4.28V7.02H2.18a11 11 0 0 0 0 9.96l3.66-2.84z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.02l3.66 2.84c.87-2.6 3.3-4.48 6.16-4.48z"
    />
  </svg>
);

const AppleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.82c.67-.82 1.13-1.97.99-3.12-1 .04-2.18.67-2.88 1.48-.63.73-1.18 1.91-1.03 3.03 1.12.09 2.25-.56 2.92-1.39z" />
  </svg>
);

function normalizeRole(role) {
  const normalized = String(role || "")
    .trim()
    .toUpperCase()
    .replace(/^ROLE_/, "");
  if (normalized === "ADMIN" || normalized === "SUPER_ADMIN") return "ADMIN";
  return "STUDENT";
}

function getPostLoginPath(role) {
  const normalized = normalizeRole(role);
  if (normalized === "ADMIN") return "/admin/dashboard";
  return "/student/home";
}

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isDark } = useTheme();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const isLogout = searchParams.get("logout");
    if (isLogout !== null) {
      localStorage.removeItem("user");
      localStorage.removeItem("token");
      localStorage.removeItem("rememberMe");
      sessionStorage.clear();
      setMessage("You have been logged out.");
      navigate("/login", { replace: true });
    }
  }, [searchParams, navigate]);

  const handleGoogleResponse = async (response) => {
    setMessage("");
    setLoading(true);
    try {
      const data = await authService.googleLogin(response.credential);
      const user = {
        userId: data.userId,
        email: data.email,
        fullName: data.fullName,
        avatarUrl: data.avatarUrl || null,
        role: normalizeRole(data.role),
        plan: data.plan || "Basic",
        streakDays: data.streakDays || 0,
      };
      localStorage.setItem("user", JSON.stringify(user));
      localStorage.setItem("token", data.token);
      navigate(getPostLoginPath(data.role), { replace: true });
    } catch (error) {
      setMessage(error.message || "Google login failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    /* global google */
    if (typeof google !== "undefined") {
      google.accounts.id.initialize({
        client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
        callback: handleGoogleResponse,
      });
      google.accounts.id.renderButton(
        document.getElementById("google-login-btn-container"),
        { theme: isDark ? "filled_black" : "outline", size: "large", width: "100%" }
      );
    }
  }, [isDark]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      const data = await authService.login({ email, password });
      const user = {
        userId: data.userId,
        email: data.email,
        fullName: data.fullName,
        avatarUrl: data.avatarUrl || null,
        role: normalizeRole(data.role),
        plan: data.plan || "Basic",
        streakDays: data.streakDays || 0,
      };

      localStorage.setItem("user", JSON.stringify(user));
      localStorage.setItem("token", data.token);

      if (rememberMe) {
        localStorage.setItem("rememberMe", "true");
      } else {
        localStorage.removeItem("rememberMe");
      }

      navigate(getPostLoginPath(data.role), { replace: true });
    } catch (error) {
      setMessage(error.message || "Login failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        background: isDark ? "#020617" : "#f4f0fe",
        transition: "background 0.3s ease",
      }}
    >
      <Navbar />

      <main
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "64px 24px",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "480px",
            background: isDark ? "#0f172a" : "#fff",
            borderRadius: "24px",
            border: isDark ? "1px solid #1e293b" : "none",
            boxShadow: isDark
              ? "0 20px 60px rgba(0,0,0,0.6)"
              : "0 20px 60px rgba(80,70,229,0.12)",
            overflow: "hidden",
            transition: "background 0.3s ease, border-color 0.3s ease",
          }}
        >
          {/* Top accent bar */}
          <div
            style={{
              height: "5px",
              background:
                "linear-gradient(90deg, #6352e5 0%, #4c45e5 60%, #8c84f0 100%)",
            }}
          />

          <div style={{ padding: "44px 40px 36px" }}>
            <div style={{ textAlign: "center", marginBottom: "28px" }}>
              <img
                src={logoFull}
                alt="FStudy"
                style={{
                  height: "64px",
                  objectFit: "contain",
                  margin: "0 auto 24px",
                  display: "block",
                  filter: isDark ? "invert(1)" : "none",
                  mixBlendMode: isDark ? "screen" : "normal",
                }}
              />

              <h1
                style={{
                  fontSize: "30px",
                  fontWeight: "900",
                  color: isDark ? "#818cf8" : "#5046e5",
                  margin: "0 0 10px",
                  letterSpacing: "-0.5px",
                }}
              >
                Welcome back
              </h1>
              <p style={{ fontSize: "15px", color: isDark ? "#94a3b8" : "#524f63", margin: 0 }}>
                Enter your credentials to continue
              </p>
            </div>

            <form onSubmit={handleLogin}>
              <div style={{ marginBottom: "20px" }}>
                <label
                  style={{
                    display: "block",
                    fontSize: "14px",
                    fontWeight: "600",
                    color: isDark ? "#f8fafc" : "#1a1637",
                    marginBottom: "8px",
                  }}
                >
                  Email
                </label>
                <input
                  type="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "13px 16px",
                    borderRadius: "12px",
                    border: isDark ? "1.5px solid #334155" : "1.5px solid #e0dbf5",
                    background: isDark ? "#1e293b" : "#fff",
                    fontSize: "15px",
                    color: isDark ? "#f8fafc" : "#1a1637",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                  onFocus={(e) =>
                    (e.currentTarget.style.borderColor = isDark ? "#818cf8" : "#7a70e8")
                  }
                  onBlur={(e) =>
                    (e.currentTarget.style.borderColor = isDark ? "#334155" : "#e0dbf5")
                  }
                />
              </div>

              <div style={{ marginBottom: "16px" }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginBottom: "8px",
                  }}
                >
                  <label
                    style={{
                      fontSize: "14px",
                      fontWeight: "600",
                      color: isDark ? "#f8fafc" : "#1a1637",
                    }}
                  >
                    Password
                  </label>
                  <Link
                    to="/forgot-password"
                    style={{
                      fontSize: "13px",
                      fontWeight: "600",
                      color: isDark ? "#818cf8" : "#5046e5",
                      textDecoration: "none",
                    }}
                  >
                    Forgot password ?
                  </Link>
                </div>
                <div style={{ position: "relative" }}>
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "13px 46px 13px 16px",
                      borderRadius: "12px",
                      border: isDark ? "1.5px solid #334155" : "1.5px solid #e0dbf5",
                      background: isDark ? "#1e293b" : "#fff",
                      fontSize: "15px",
                      color: isDark ? "#f8fafc" : "#1a1637",
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                    onFocus={(e) =>
                      (e.currentTarget.style.borderColor = isDark ? "#818cf8" : "#7a70e8")
                    }
                    onBlur={(e) =>
                      (e.currentTarget.style.borderColor = isDark ? "#334155" : "#e0dbf5")
                    }
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    style={{
                      position: "absolute",
                      right: "12px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      display: "flex",
                      padding: 0,
                    }}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                  >
                    <EyeIcon open={showPassword} isDark={isDark} />
                  </button>
                </div>
              </div>

              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  fontSize: "14px",
                  color: isDark ? "#cbd5e1" : "#1a1637",
                  marginBottom: "24px",
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  style={{
                    width: "18px",
                    height: "18px",
                    accentColor: "#5046e5",
                  }}
                />
                Remember me
              </label>

              {message && (
                <p
                  style={{
                    fontSize: "13px",
                    color: "#ef4444",
                    margin: "-12px 0 16px",
                  }}
                >
                  {message}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                style={{
                  width: "100%",
                  padding: "15px",
                  borderRadius: "12px",
                  border: "none",
                  background:
                    "linear-gradient(135deg, #6352e5 0%, #4c45e5 60%, #8c84f0 100%)",
                  color: "#fff",
                  fontSize: "16px",
                  fontWeight: "700",
                  cursor: loading ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  boxShadow: "0 8px 24px rgba(80,70,229,0.3)",
                }}
              >
                {loading ? "Signing in..." : "Sign In"}
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#fff"
                  strokeWidth="2.5"
                >
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </button>
            </form>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                margin: "28px 0",
              }}
            >
              <div style={{ flex: 1, height: "1px", background: isDark ? "#334155" : "#e8e4f5" }} />
              <span
                style={{
                  fontSize: "12px",
                  fontWeight: "600",
                  letterSpacing: "0.5px",
                  color: isDark ? "#64748b" : "#9892ab",
                }}
              >
                OR CONTINUE WITH
              </span>
              <div style={{ flex: 1, height: "1px", background: isDark ? "#334155" : "#e8e4f5" }} />
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "12px",
                marginBottom: "28px",
              }}
            >
              <div style={{ position: "relative", display: "flex", flex: 1 }}>
                <button
                  type="button"
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                    padding: "12px",
                    borderRadius: "12px",
                    border: isDark ? "1.5px solid #334155" : "1.5px solid #e0dbf5",
                    background: isDark ? "#1e293b" : "#fff",
                    fontSize: "15px",
                    fontWeight: "600",
                    color: isDark ? "#f8fafc" : "#1a1637",
                    cursor: "pointer",
                    pointerEvents: "none",
                  }}
                >
                  <GoogleIcon />
                  Google
                </button>
                <div
                  id="google-login-btn-container"
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    height: "100%",
                    opacity: 0,
                    overflow: "hidden",
                    cursor: "pointer",
                  }}
                />
              </div>
              <button
                type="button"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  padding: "12px",
                  borderRadius: "12px",
                  border: isDark ? "1.5px solid #334155" : "1.5px solid #e0dbf5",
                  background: isDark ? "#1e293b" : "#fff",
                  fontSize: "15px",
                  fontWeight: "600",
                  color: isDark ? "#f8fafc" : "#1a1637",
                  cursor: "pointer",
                }}
              >
                <AppleIcon />
                Apple
              </button>
            </div>

            <p
              style={{
                textAlign: "center",
                fontSize: "14px",
                color: isDark ? "#94a3b8" : "#6b6880",
                margin: 0,
              }}
            >
              Don't have an account ?{" "}
              <Link
                to="/register"
                style={{
                  color: isDark ? "#818cf8" : "#5046e5",
                  fontWeight: "700",
                  textDecoration: "none",
                }}
              >
                Create account
              </Link>
            </p>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
