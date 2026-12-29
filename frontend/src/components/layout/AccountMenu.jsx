import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { NavLink, useNavigate } from "react-router-dom";
import { ChevronDown, ChevronUp, LogOut, Settings, User } from "lucide-react";
import UserAvatar from "../common/UserAvatar";

const links = [
  { label: "Profile", path: "/student/profile", icon: User },
  { label: "Settings", path: "/student/settings", icon: Settings },
];

export default function AccountMenu({ name, avatarUrl, role, sidebar, collapsed, admin }) {
  const trigger = useRef(null);
  const panel = useRef(null);
  const [position, setPosition] = useState(null);
  const navigate = useNavigate();
  const Chevron = sidebar ? ChevronUp : ChevronDown;

  useEffect(() => {
    if (!position) return;
    const close = () => setPosition(null);
    function outside(event) {
      if (!trigger.current.contains(event.target) && !panel.current.contains(event.target)) close();
    }
    function escape(event) {
      if (event.key === "Escape") {
        close();
        trigger.current.focus();
      }
    }
    panel.current.querySelector("a, button").focus({ preventScroll: true });
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close);
    };
  }, [position]);

  function toggle() {
    const rect = trigger.current.getBoundingClientRect();
    setPosition(position ? null : sidebar
      ? { left: rect.left, bottom: window.innerHeight - rect.top + 8 }
      : { right: window.innerWidth - rect.right, top: rect.bottom + 8 });
  }

  function logout() {
    localStorage.removeItem("user");
    localStorage.removeItem("token");
    localStorage.removeItem("rememberMe");
    sessionStorage.clear();
    navigate("/login", { replace: true });
  }

  const row = "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition-colors";
  return (
    <>
      <button type="button" ref={trigger} onClick={toggle} aria-label={`Account for ${name}`}
        aria-expanded={!!position}
        className="flex min-w-0 items-center gap-2 rounded-full p-1 text-left text-gray-900 hover:bg-gray-100 aria-expanded:bg-indigo-500/10">
        <UserAvatar name={name} avatarUrl={avatarUrl} size={sidebar ? 28 : 36} fontSize={sidebar ? 11 : 13} />
        {!collapsed && <>
          <span className="flex min-w-0 max-w-40 flex-col leading-snug">
            <span className="truncate text-[13px] font-bold">{name}</span>
            {role && <span className="text-[11px] font-medium text-gray-500">{role}</span>}
          </span>
          <Chevron size={14} className="mr-1 shrink-0 text-gray-400" />
        </>}
      </button>
      {position && createPortal(
        <nav ref={panel} aria-label="Account" style={position}
          className="fixed z-[100] m-0 w-48 rounded-2xl border border-gray-200 bg-white p-2 shadow-xl">
          {!admin && <>
            {links.map(({ label, path, icon: Icon }) => (
              <NavLink key={path} to={path} onClick={() => setPosition(null)}
                className={({ isActive }) => row + (isActive
                  ? " bg-indigo-50 text-indigo-600"
                  : " text-gray-700 hover:bg-gray-100")}>
                <Icon size={16} />{label}
              </NavLink>
            ))}
            <hr className="my-1.5 border-gray-200" />
          </>}
          <button type="button" onClick={logout} className={row + " text-red-600 dark:text-red-300 hover:bg-red-500/10"}>
            <LogOut size={16} />Logout
          </button>
        </nav>, document.body
      )}
    </>
  );
}
