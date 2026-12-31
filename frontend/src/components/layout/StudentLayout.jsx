import { useState, useEffect } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useSidebar, SidebarContext } from "../../hooks/useSidebar";
import ErrorBoundary from "../common/ErrorBoundary";
import StudentSidebar from "./StudentSidebar";
import StudentTopbar from "./StudentTopbar";
import ThemeStars from "../common/ThemeStars";
import MajorOnboardingModal from "../student/MajorOnboardingModal";
import { useHistory, HistoryContext } from "../../hooks/useHistory";
import { userService } from "../../services/userService";

function StudentLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { history, addToHistory, clearHistory } = useHistory();
  const sidebar = useSidebar();
  const [narrow, setNarrow] = useState(() => matchMedia("(max-width: 680px)").matches);
  useEffect(() => {
    const query = matchMedia("(max-width: 680px)");
    const resize = () => setNarrow(query.matches);
    query.addEventListener("change", resize);
    return () => query.removeEventListener("change", resize);
  }, []);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => setExpanded(false), [pathname, narrow]);
  const navigation = narrow
    ? { ...sidebar, collapsed: !expanded, toggle: () => setExpanded(value => !value) }
    : sidebar;

  // Bộ lọc xem của trang Home, không phải ngành thật trong DB: Home đổi nó qua
  // setSelectedMajorId nên chọn "All Majors" chỉ mở rộng danh sách đang xem.
  // Đổi ngành thật chỉ diễn ra ở Profile và ở modal onboarding.
  const [selectedMajorId, setSelectedMajorId] = useState(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [userProfile, setUserProfile] = useState(null);
  // Chưa biết user có ngành hay chưa thì không render gì: render trước rồi mới bật
  // modal sẽ để lọt một nhịp mà toàn bộ trang đã fetch xong và bấm được.
  const [majorChecked, setMajorChecked] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const fetchUser = async () => {
      try {
        const stored = JSON.parse(localStorage.getItem("user") || "{}");
        const userId = stored.userId || stored.id;
        const profile = await userService.getProfile(userId || "me");
        if (isMounted && profile) {
          setUserProfile(profile);
          if (profile.majorId) {
            setSelectedMajorId(profile.majorId);
          } else {
            // Show onboarding modal if user has no major set
            setShowOnboarding(true);
          }
        }
      } catch (err) {
        console.warn("Could not fetch user profile for major check:", err);
      } finally {
        if (isMounted) setMajorChecked(true);
      }
    };
    fetchUser();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleCourseClick = (courseId, semester) => {
    addToHistory({ type: "course", label: courseId, courseId, semester });
    navigate(`/student/courses/${courseId}`);
  };

  const handleFileClick = (file) => {
    addToHistory({ type: "file", label: file.name, file });
    navigate(`/student/documents/${file.id}`);
  };

  const handleHistoryClick = (item) => {
    if (item.type === "course") {
      navigate(`/student/courses/${item.courseId}`);
    } else {
      const docId = item.file?.documentId || item.file?.id || item.documentId || item.id;
      if (docId) {
        navigate(`/student/documents/${docId}`);
      }
    }
  };

  if (!majorChecked) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center text-sm font-semibold text-slate-400">
        Loading...
      </div>
    );
  }

  return (
    <SidebarContext.Provider value={navigation}>
      <HistoryContext.Provider value={{ addToHistory }}>
        <div
          className="student-shell min-h-screen grid bg-slate-50 dark:bg-slate-950 transition-colors duration-300"
          style={{
            gridTemplateColumns: narrow || navigation.collapsed ? "60px 1fr" : "234px 1fr",
          }}
        >
          <ThemeStars />
          <div
            className="sticky top-0 h-screen overflow-hidden transition-[width] duration-200"
            style={{ width: narrow && expanded ? 234 : "100%", zIndex: narrow && expanded ? 20 : undefined }}
          >
            <StudentSidebar
              history={history}
              onHistoryClick={handleHistoryClick}
              onClearHistory={clearHistory}
              userProfile={userProfile}
            />
          </div>
          <div className="min-w-0 flex flex-col">
            <StudentTopbar
              onCourseClick={handleCourseClick}
              onFileClick={handleFileClick}
              userProfile={userProfile}
            />
            <main className="student-main p-0 flex-1 flex flex-col transition-colors">
              <ErrorBoundary resetKey={pathname}>
                <Outlet context={{ selectedMajorId, setSelectedMajorId, userProfile }} />
              </ErrorBoundary>
            </main>
          </div>
        </div>

        {showOnboarding && (
          <MajorOnboardingModal
            isOpen
            onClose={() => setShowOnboarding(false)}
            onMajorSelected={(majorId) => {
              setSelectedMajorId(majorId);
              setShowOnboarding(false);
            }}
          />
        )}
      </HistoryContext.Provider>
    </SidebarContext.Provider>
  );
}

export default StudentLayout;
