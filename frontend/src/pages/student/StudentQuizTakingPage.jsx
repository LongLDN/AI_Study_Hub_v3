import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { practiceTestApi } from "../../services/practiceTestApi";
import SubmitQuizModal from "../../components/student/SubmitQuizModal";

function getCurrentUserId() {
  try {
    const user = JSON.parse(localStorage.getItem("user") || "{}");
    const value = user.userId ?? user.id ?? localStorage.getItem("aiStudyUserId");
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
  } catch {
    return 1;
  }
}

function StudentQuizTakingPage() {
  const { quizId } = useParams();
  const currentUserId = getCurrentUserId();
  const navigate = useNavigate();
  const location = useLocation();
  const resumeData = location.state?.resumeData;

  const [test, setTest] = useState(null);
  const [answers, setAnswers] = useState(resumeData?.answers || {});
  const [flagged, setFlagged] = useState({});
  const [currentIndex, setCurrentIndex] = useState(
    resumeData?.lastQuestionIndex || 0,
  );
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState("");
  const attemptIdRef = useRef(resumeData?.attemptId || null);

  useEffect(() => {
    practiceTestApi
      .get(quizId)
      .then((data) => {
        setTest(data);
        const totalSec = Number(data.timeLimit || 20) * 60;
        const spent = resumeData?.timeSpentSeconds || 0;
        setSecondsLeft(Math.max(0, totalSec - spent));
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [quizId]);

  // Timer
  useEffect(() => {
    if (!test || secondsLeft <= 0 || submitting) return;
    const timer = window.setInterval(
      () => setSecondsLeft((v) => Math.max(0, v - 1)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [secondsLeft, submitting, test]);

  const questions = test?.questions || [];
  const currentQuestion = questions[currentIndex];
  const answeredQuestionIds = new Set(questions.filter((question) =>
    question.options.some((option) => option.id === answers[question.id]),
  ).map((question) => question.id));
  const answeredCount = answeredQuestionIds.size;
  const totalSeconds = test ? Number(test.timeLimit || 20) * 60 : 0;
  const timeSpent = useMemo(
    () => Math.max(0, totalSeconds - secondsLeft),
    [secondsLeft, totalSeconds],
  );
  const minutes = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, "0");
  const isUrgent = secondsLeft > 0 && secondsLeft < 120;

  const saveProgress = async (newIndex, newAnswers) => {
    try {
      const result = await practiceTestApi.saveProgress(quizId, {
        userId: currentUserId,
        lastQuestionIndex: newIndex,
        timeSpentSeconds: timeSpent,
        answers: newAnswers,
      });
      if (result?.attemptId) attemptIdRef.current = result.attemptId;
    } catch {
      /* silent */
    }
  };

  const goToQuestion = async (index) => {
    setCurrentIndex(index);
    await saveProgress(index, answers);
  };

  const chooseAnswer = async (questionId, optionId) => {
    const newAnswers = { ...answers, [questionId]: optionId };
    setAnswers(newAnswers);
    await saveProgress(currentIndex, newAnswers);
  };

  const toggleFlag = (questionId) =>
    setFlagged((prev) => ({ ...prev, [questionId]: !prev[questionId] }));

  const submitQuiz = async () => {
    try {
      setSubmitting(true);
      setError("");
      const result = await practiceTestApi.submit(quizId, {
        userId: currentUserId,
        timeSpentSeconds: timeSpent,
        answers,
      });
      navigate(`/student/quiz/${quizId}/result`, {
        state: { attemptId: result.attemptId },
      });
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
      setShowModal(false);
    }
  };

  // â”€â”€ Loading / error â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (loading)
    return (
      <div
        className="student-state text-sm"
        style={{ color: "var(--dark-muted, #9ca3af)" }}
      >
        Loading quiz...
      </div>
    );
  if (error && !test)
    return (
      <div className="student-state p-7">
        <div className="error-message mb-4 px-4 py-3 rounded-xl"
          style={{
            background: "var(--dark-danger-bg, #fef2f2)",
            border: "1px solid #fecaca",
          }}
        >
          {error}
        </div>
        <button
          onClick={() => navigate("/student/practice-tests")}
          className="px-5 py-2.5 bg-indigo-600 text-white text-sm font-semibold rounded-xl"
        >
          Back to tests
        </button>
      </div>
    );
  if (!currentQuestion)
    return (
      <div
        className="student-state text-sm"
        style={{ color: "var(--dark-muted, #9ca3af)" }}
      >
        This quiz has no questions.
      </div>
    );

  return (
    <div style={{ background: "var(--dark-inset, #f5f6fa)", minHeight: "calc(100vh - 64px)" }}>
      {/* Submit modal */}
      {showModal && (
        <SubmitQuizModal
          answeredCount={answeredCount}
          totalCount={questions.length}
          timeSpentSeconds={timeSpent}
          submitting={submitting}
          onSubmit={submitQuiz}
          onClose={() => !submitting && setShowModal(false)}
        />
      )}

      {/* â”€â”€ Sub-topbar â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div
        style={{ background: "var(--color-surface)", borderBottom: "1px solid var(--dark-border, #e5e7eb)" }}
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-5 sm:px-6"
      >
        <div>
          <p
            className="text-[10px] font-semibold uppercase tracking-widest"
            style={{ color: "var(--dark-muted, #9ca3af)" }}
          >
            Practice Test
          </p>
          <h1 className="text-sm font-bold" style={{ color: "var(--dark-title, #111827)" }}>
            {test.title}
          </h1>
        </div>

        {/* Progress */}
        <div className="col-span-2 row-start-2 flex min-w-0 items-center gap-2 sm:col-span-1 sm:col-start-2 sm:row-start-1">
          <span
            className="text-sm font-bold flex-shrink-0"
            style={{ color: "var(--dark-accent, #6366f1)" }}
          >
            {answeredCount}/{questions.length}
          </span>
          <div
            className="flex-1 h-1 rounded-full overflow-hidden"
            role="progressbar"
            aria-label="Questions answered"
            aria-valuemin={0}
            aria-valuemax={questions.length}
            aria-valuenow={answeredCount}
            style={{ background: "var(--dark-border, #e5e7eb)" }}
          >
            <div
              className="h-1 rounded-full transition-all duration-300"
              style={{
                background: "#6366f1",
                width: `${Math.round((answeredCount / questions.length) * 100)}%`,
              }}
            />
          </div>
        </div>

        {/* Timer + Finish */}
        <div className="flex items-center gap-3 flex-shrink-0">
          <div className="flex items-center gap-1.5">
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke={isUrgent ? "#ef4444" : "var(--dark-muted, #6b7280)"}
              strokeWidth="2"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M12 6v6l4 2" />
            </svg>
            <span
              className="text-sm font-semibold tabular-nums"
              style={{ color: isUrgent ? "var(--dark-danger, #ef4444)" : "var(--dark-copy, #374151)" }}
            >
              {minutes}:{secs}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="px-4 py-1.5 text-sm font-semibold rounded-full transition-colors"
            style={{
              background: "var(--dark-selected, #ede9fe)",
              color: "var(--dark-accent, #6366f1)",
              border: "1px solid #c4b5fd",
            }}
          >
            Finish
          </button>
        </div>
      </div>

      {error && (
        <div className="error-message mx-7 mt-4 px-4 py-3 rounded-xl"
          style={{
            background: "var(--dark-danger-bg, #fef2f2)",
            border: "1px solid #fecaca",
          }}
        >
          {error}
        </div>
      )}

      {/* â”€â”€ Main content â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div className="grid items-start gap-4 p-3 sm:p-4 lg:grid-cols-[15rem_minmax(0,1fr)] lg:p-5">
        {/* Question card */}
        <div
          className="min-w-0 bg-white rounded-2xl lg:col-start-2 lg:row-start-1"
          style={{ border: "1px solid var(--dark-border, #e5e7eb)" }}
        >
          <div className="p-4 sm:p-5">
            <div className="mb-3">
              <span
                className="inline-block px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider"
                style={{ background: "var(--dark-selected, #ede9fe)", color: "var(--dark-accent, #6366f1)" }}
              >
                Question {currentIndex + 1}
              </span>
            </div>

            <h2
              className="mb-4 text-lg font-bold leading-snug sm:text-xl"
              style={{ color: "var(--dark-title, #111827)" }}
            >
              {currentQuestion.question}
            </h2>

            <div className="flex flex-col gap-2">
              {currentQuestion.options.map((option) => {
                const selected = answers[currentQuestion.id] === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => chooseAnswer(currentQuestion.id, option.id)}
                    aria-pressed={selected}
                    className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors sm:px-4"
                    style={{
                      border: selected
                        ? "1.5px solid #6366f1"
                        : "1px solid var(--dark-border, #e5e7eb)",
                      background: selected ? "var(--dark-selected, #f5f3ff)" : "var(--color-surface)",
                      color: selected ? "var(--dark-accent, #4f46e5)" : "var(--dark-copy, #374151)",
                      fontWeight: selected ? 600 : 400,
                    }}
                  >
                    <span
                      className="flex-shrink-0 w-5 h-5 rounded-full"
                      style={{
                        border: selected
                          ? "5px solid #6366f1"
                          : "1.5px solid var(--dark-control, #d1d5db)",
                        background: "var(--color-surface)",
                        flexShrink: 0,
                        minWidth: "20px",
                        minHeight: "20px",
                      }}
                    />
                    {selected && flagged[currentQuestion.id] && (
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="#6366f1"
                        className="flex-shrink-0"
                      >
                        <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
                        <line
                          x1="4"
                          y1="22"
                          x2="4"
                          y2="15"
                          stroke="#6366f1"
                          strokeWidth="2"
                        />
                      </svg>
                    )}
                    <span className="flex-1">{option.content}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Nav buttons */}
          <div
            className="flex items-center justify-between px-4 py-2.5 sm:px-5"
            style={{ borderTop: "1px solid var(--dark-border, #f3f4f6)" }}
          >
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => goToQuestion(currentIndex - 1)}
              className="flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl transition-colors"
              style={{
                border: "1px solid var(--dark-border, #e5e7eb)",
                background: "var(--color-surface)",
                color: currentIndex === 0 ? "#d1d5db" : "var(--dark-copy, #374151)",
                cursor: currentIndex === 0 ? "not-allowed" : "pointer",
              }}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
              Previous
            </button>

            {currentIndex === questions.length - 1 ? (
              <button
                type="button"
                onClick={() => setShowModal(true)}
                className="flex items-center gap-2 px-6 py-2.5 text-sm font-bold rounded-xl text-white"
                style={{ background: "#6366f1" }}
              >
                Submit Quiz
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goToQuestion(currentIndex + 1)}
                className="flex items-center gap-2 px-6 py-2.5 text-sm font-bold rounded-xl text-white"
                style={{ background: "#6366f1" }}
              >
                Next
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="white"
                  strokeWidth="2.5"
                >
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </button>
            )}
          </div>
        </div>

        {/* Question Map */}
        <div
          className="min-w-0 bg-white rounded-2xl shadow-sm lg:col-start-1 lg:row-start-1"
          style={{ border: "1px solid var(--dark-control, #cbd5e1)" }}
        >
          <div className="flex items-center justify-between px-3 pt-3 pb-2">
            <h2 className="text-sm font-bold" style={{ color: "var(--dark-title, #111827)" }}>
              Question Map
            </h2>
            <button
              type="button"
              aria-label="Flag question"
              aria-pressed={!!flagged[currentQuestion.id]}
              title={flagged[currentQuestion.id] ? "Remove flag" : "Flag question for review"}
              onClick={() => toggleFlag(currentQuestion.id)}
              className="p-1 rounded-lg transition-colors hover:bg-gray-50"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill={flagged[currentQuestion.id] ? "#ef4444" : "none"}
                stroke={flagged[currentQuestion.id] ? "#ef4444" : "var(--dark-muted, #9ca3af)"}
                strokeWidth="2"
              >
                <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
                <line x1="4" y1="22" x2="4" y2="15" />
              </svg>
            </button>
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 pb-3">
            <div className="flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ background: "var(--dark-control, #d1d5db)" }}
              />
              <span
                className="text-[11px] font-semibold"
                style={{ color: "var(--dark-muted, #9ca3af)" }}
              >
                Unanswered
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ background: "#6ee7b7" }}
              />
              <span
                className="text-[11px] font-semibold"
                style={{ color: "var(--dark-muted, #9ca3af)" }}
              >
                Answered
              </span>
            </div>
          </div>

          {/* Grid */}
          <div className="grid grid-cols-5 gap-1.5 px-3 pb-3 sm:max-lg:grid-cols-10">
            {questions.map((q, index) => {
              const isAnswered = answeredQuestionIds.has(q.id);
              const isCurrent = index === currentIndex;
              const isFlaggedQ = flagged[q.id];
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => goToQuestion(index)}
                  aria-current={isCurrent ? "step" : undefined}
                  aria-label={`Question ${index + 1}, ${isAnswered ? "answered" : "unanswered"}${isFlaggedQ ? ", flagged" : ""}`}
                  className="relative h-9 w-full rounded-lg text-sm font-semibold transition-colors hover:brightness-110"
                  style={{
                    background: isAnswered ? "var(--dark-success-bg, #ecfdf5)" : "var(--dark-inset, #f1f5f9)",
                    color: isAnswered ? "var(--dark-success, #047857)" : "var(--dark-copy, #334155)",
                    border: isCurrent
                      ? "2px solid var(--dark-accent, #6366f1)"
                      : isAnswered
                        ? "1px solid var(--dark-success, #6ee7b7)"
                        : "1px solid var(--dark-control, #cbd5e1)",
                    boxShadow: isCurrent
                      ? "0 0 0 3px rgba(124, 58, 237, 0.12)"
                      : "none",
                  }}
                >
                  {index + 1}
                  {isFlaggedQ && (
                    <span
                      className="absolute"
                      style={{ top: "-3px", right: "-3px" }}
                    >
                      <svg
                        width="10"
                        height="10"
                        viewBox="0 0 24 24"
                        fill="#ef4444"
                        stroke="none"
                      >
                        <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
                      </svg>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export default StudentQuizTakingPage;
