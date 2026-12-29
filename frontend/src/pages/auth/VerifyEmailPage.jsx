import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import Navbar from "../../components/landing/Navbar";
import Footer from "../../components/landing/Footer";
import { authService } from "../../services/authService";
import { useTheme } from "../../context/ThemeContext";

const ShieldIcon = () => (
  <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#6352e5" strokeWidth="1.6">
    <path d="M12 2 4 5v6c0 5 3.5 8.5 8 11 4.5-2.5 8-6 8-11V5z" />
    <rect x="9.5" y="11" width="5" height="4.5" rx="1" />
    <path d="M10.5 11V9.5a1.5 1.5 0 0 1 3 0V11" />
  </svg>
);

export default function VerifyEmailPage() {
  const { isDark } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const urlToken = searchParams.get("token") || "";
  const email = location.state?.email || "";

  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [loading, setLoading] = useState(false);
  const inputRefs = useRef([]);
  const isVerifyingRef = useRef(false);

  const verifyToken = async (tokenValue) => {
    const value = tokenValue.trim();
    if (!value) {
      setIsError(true);
      setMessage("Please enter the 6-digit code from your email.");
      return;
    }

    if (isVerifyingRef.current) return;
    isVerifyingRef.current = true;

    setMessage("");
    setIsError(false);
    setLoading(true);

    try {
      const data = await authService.verifyEmail(value);
      setIsError(false);
      setMessage(data?.message || "Email verified successfully!");
      setTimeout(() => navigate("/login", { replace: true }), 1200);
    } catch (error) {
      const errMsg = error.message || "";
      if (errMsg.toLowerCase().includes("already verified") || errMsg.toLowerCase().includes("already active")) {
        setIsError(false);
        setMessage("Email is already verified. Redirecting to login...");
        setTimeout(() => navigate("/login", { replace: true }), 1200);
      } else {
        setIsError(true);
        setMessage(errMsg || "Verification failed. Please check the code and try again.");
        isVerifyingRef.current = false;
        setLoading(false);
      }
    }
  };

  // Auto-verify khi vào từ link email (có ?token= trong URL)
  useEffect(() => {
    if (urlToken) verifyToken(urlToken);
  }, [urlToken]);

  const handleDigitChange = (index, value) => {
    const digit = value.replace(/\D/g, "").slice(-1);
    const newDigits = [...digits];
    newDigits[index] = digit;
    setDigits(newDigits);

    if (digit && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    if (digit && index === 5) {
      const code = newDigits.join("");
      if (code.length === 6) {
        verifyToken(code);
      }
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    const newDigits = ["", "", "", "", "", ""];
    pasted.split("").forEach((ch, i) => { newDigits[i] = ch; });
    setDigits(newDigits);
    const nextEmpty = pasted.length < 6 ? pasted.length : 5;
    inputRefs.current[nextEmpty]?.focus();
    if (pasted.length === 6) {
      verifyToken(pasted);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    verifyToken(digits.join(""));
  };

  const isComplete = digits.every((d) => d !== "");

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: isDark ? "#020617" : "#f4f0fe", transition: "background 0.3s ease" }}>
      <Navbar />
      <main style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "64px 24px" }}>
        <div style={{ width: "100%", maxWidth: "480px", background: isDark ? "#0f172a" : "#fff", borderRadius: "24px", border: isDark ? "1px solid #1e293b" : "none", boxShadow: isDark ? "0 20px 60px rgba(0,0,0,0.6)" : "0 20px 60px rgba(80,70,229,0.12)", overflow: "hidden", transition: "background 0.3s ease, border-color 0.3s ease" }}>
          <div style={{ height: "5px", background: "linear-gradient(90deg, #6352e5 0%, #4c45e5 60%, #8c84f0 100%)" }} />

          <div style={{ padding: "44px 40px 36px" }}>
            {/* Header */}
            <div style={{ textAlign: "center", marginBottom: "32px" }}>
              <div style={{ width: "80px", height: "80px", borderRadius: "20px", background: isDark ? "rgba(129, 140, 248, 0.15)" : "rgba(99,82,229,0.1)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 20px" }}>
                <ShieldIcon />
              </div>
              <p style={{ fontSize: "12.5px", fontWeight: "700", letterSpacing: "1.5px", color: isDark ? "#818cf8" : "#5046e5", margin: "0 0 12px" }}>
                IDENTITY VERIFICATION
              </p>
              <h1 style={{ fontSize: "24px", fontWeight: "900", color: isDark ? "#f8fafc" : "#1a1637", margin: "0 0 14px", letterSpacing: "-0.5px" }}>
                {urlToken ? "Verifying..." : "Check your email"}
              </h1>
              {!urlToken && (
                <p style={{ fontSize: "13px", color: isDark ? "#94a3b8" : "#524f63", margin: 0, lineHeight: "1.6" }}>
                  We sent a 6-digit code to{" "}
                  {email
                    ? <strong style={{ color: isDark ? "#f8fafc" : "#1a1637" }}>{email}</strong>
                    : "your email address"
                  }
                </p>
              )}
            </div>

            {/* Form nhập mã 6 số */}
            {!urlToken && (
              <form onSubmit={handleSubmit}>
                <div style={{ display: "flex", gap: "10px", justifyContent: "center", marginBottom: "28px" }}>
                  {digits.map((digit, i) => (
                    <input
                      key={i}
                      ref={(el) => (inputRefs.current[i] = el)}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={digit}
                      onChange={(e) => handleDigitChange(i, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(i, e)}
                      onPaste={i === 0 ? handlePaste : undefined}
                      style={{
                        width: "52px",
                        height: "60px",
                        textAlign: "center",
                        fontSize: "20px",
                        fontWeight: "800",
                        color: isDark ? "#f8fafc" : "#1a1637",
                        border: isDark
                          ? digit ? "2px solid #818cf8" : "2px solid #334155"
                          : digit ? "2px solid #5046e5" : "2px solid #e0dbf5",
                        borderRadius: "12px",
                        outline: "none",
                        background: isDark
                          ? digit ? "rgba(129, 140, 248, 0.15)" : "#1e293b"
                          : digit ? "#f4f0fe" : "#fff",
                        transition: "all 0.15s ease",
                        cursor: "text",
                      }}
                      onFocus={(e) => (e.currentTarget.style.borderColor = isDark ? "#818cf8" : "#7a70e8")}
                      onBlur={(e) => (e.currentTarget.style.borderColor = isDark ? (digit ? "#818cf8" : "#334155") : (digit ? "#5046e5" : "#e0dbf5"))}
                    />
                  ))}
                </div>

                {message && (
                  <p className={isError ? "error-message" : undefined} style={{ fontSize: "12.5px", fontWeight: "600", color: isError ? "#ef4444" : "#22c55e", margin: "-8px 0 18px", textAlign: "center", lineHeight: "1.5" }}>
                    {message}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading || !isComplete}
                  style={{
                    width: "100%",
                    padding: "15px",
                    borderRadius: "12px",
                    border: "none",
                    background: isComplete && !loading
                      ? "linear-gradient(135deg, #6352e5 0%, #4c45e5 60%, #8c84f0 100%)"
                      : isDark ? "#334155" : "#d8d4e8",
                    color: "#fff",
                    fontSize: "14px",
                    fontWeight: "700",
                    cursor: isComplete && !loading ? "pointer" : "not-allowed",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                    boxShadow: isComplete && !loading ? "0 8px 24px rgba(80,70,229,0.3)" : "none",
                    transition: "all 0.2s",
                  }}
                >
                  {loading ? "Verifying..." : "Verify email"}
                  {!loading && (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5">
                      <path d="M5 12h14M12 5l7 7-7 7" />
                    </svg>
                  )}
                </button>
              </form>
            )}

            {/* Message khi auto-verify từ link */}
            {urlToken && message && (
              <p className={isError ? "error-message" : undefined} style={{ fontSize: "12.5px", fontWeight: "600", color: isError ? "#ef4444" : "#22c55e", textAlign: "center", lineHeight: "1.5" }}>
                {message}
              </p>
            )}

            <p style={{ textAlign: "center", fontSize: "12.5px", color: isDark ? "#94a3b8" : "#6b6880", margin: "20px 0 0" }}>
              Didn't receive the email? Check your inbox or spam folder.
            </p>

            <div style={{ height: "1px", background: isDark ? "#334155" : "#e8e4f5", margin: "24px 0" }} />

            <p style={{ textAlign: "center", fontSize: "12.5px", margin: 0 }}>
              <Link to="/login" style={{ color: isDark ? "#818cf8" : "#5046e5", fontWeight: "700", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={isDark ? "#818cf8" : "#5046e5"} strokeWidth="2.5">
                  <path d="M19 12H5M12 19l-7-7 7-7" />
                </svg>
                Back to login
              </Link>
            </p>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
