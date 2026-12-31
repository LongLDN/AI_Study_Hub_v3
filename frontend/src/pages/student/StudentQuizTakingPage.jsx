import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, Clock, Flag, Keyboard } from "lucide-react";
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

function getOptionLabel(index) {
  return index < 26 ? String.fromCharCode(65 + index) : String(index + 1);
}

function isEditableElement(target) {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

function hasAnswer(value) {
  return value !== undefined && value !== null && value !== "";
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
  const [mapFilter, setMapFilter] = useState("all");
  const [error, setError] = useState("");
  const attemptIdRef = useRef(resumeData?.attemptId || null);
  const answersRef = useRef(resumeData?.answers || {});
  const currentIndexRef = useRef(resumeData?.lastQuestionIndex || 0);
  const timeSpentRef = useRef(0);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

  useEffect(() => {
    practiceTestApi
      .get(quizId)
      .then((data) => {
        setTest(data);
        const maxIndex = Math.max(0, (data?.questions?.length || 1) - 1);
        const safeIndex = Math.min(
          Math.max(0, Number(resumeData?.lastQuestionIndex) || 0),
          maxIndex,
        );
        currentIndexRef.current = safeIndex;
        setCurrentIndex(safeIndex);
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
  const answeredCount = useMemo(
    () => questions.filter((q) => hasAnswer(answers[q.id])).length,
    [answers, questions],
  );
  const flaggedCount = useMemo(
    () => questions.filter((q) => Boolean(flagged[q.id])).length,
    [flagged, questions],
  );
  const unansweredCount = Math.max(0, questions.length - answeredCount);
  const progressPercent = questions.length
    ? Math.round((answeredCount / questions.length) * 100)
    : 0;
  const totalSeconds = test ? Number(test.timeLimit || 20) * 60 : 0;
  const timeSpent = useMemo(
    () => Math.max(0, totalSeconds - secondsLeft),
    [secondsLeft, totalSeconds],
  );
  timeSpentRef.current = timeSpent;
  const minutes = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, "0");
  const isUrgent = secondsLeft > 0 && secondsLeft < 120;

  const filteredQuestions = useMemo(() => {
    const items = questions.map((q, index) => ({ q, index }));
    if (mapFilter === "unanswered") {
      return items.filter(({ q }) => !hasAnswer(answers[q.id]));
    }
    if (mapFilter === "flagged") {
      return items.filter(({ q }) => Boolean(flagged[q.id]));
    }
    return items;
  }, [answers, flagged, mapFilter, questions]);

  const saveProgress = useCallback(
    async (newIndex, newAnswers) => {
      try {
        const result = await practiceTestApi.saveProgress(quizId, {
          userId: currentUserId,
          lastQuestionIndex: newIndex,
          timeSpentSeconds: timeSpentRef.current,
          answers: newAnswers,
        });
        if (result?.attemptId) attemptIdRef.current = result.attemptId;
      } catch {
        /* silent */
      }
    },
    [currentUserId, quizId],
  );

  const goToQuestion = useCallback(
    async (index) => {
      if (questions.length === 0) return;
      const clamped = Math.min(Math.max(0, index), questions.length - 1);
      if (clamped === currentIndexRef.current) return;
      currentIndexRef.current = clamped;
      setCurrentIndex(clamped);
      await saveProgress(clamped, answersRef.current);
    },
    [questions.length, saveProgress],
  );

  const chooseAnswer = useCallback(
    async (questionId, optionId) => {
      if (answersRef.current[questionId] === optionId) return;
      const newAnswers = { ...answersRef.current, [questionId]: optionId };
      answersRef.current = newAnswers;
      setAnswers(newAnswers);
      await saveProgress(currentIndexRef.current, newAnswers);
    },
    [saveProgress],
  );

  const toggleFlag = useCallback(
    (questionId) =>
      setFlagged((prev) => ({ ...prev, [questionId]: !prev[questionId] })),
    [],
  );

  const jumpToNextUnanswered = useCallback(() => {
    if (questions.length === 0) return;
    for (let offset = 1; offset <= questions.length; offset += 1) {
      const idx = (currentIndexRef.current + offset) % questions.length;
      if (!hasAnswer(answersRef.current[questions[idx].id])) {
        goToQuestion(idx);
        return;
      }
    }
  }, [goToQuestion, questions]);

  // Keyboard shortcuts: Left/Right to navigate, letters (A-Z) or numbers (1-9) to select, F to flag
  useEffect(() => {
    if (loading || submitting || !currentQuestion) return;

    const handleKeyDown = (event) => {
      if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      if (showModal) {
        if (event.key === "Escape") {
          event.preventDefault();
          setShowModal(false);
        }
        return;
      }

      if (isEditableElement(event.target)) return;

      const options = currentQuestion.options || [];

      if (event.key === "ArrowRight") {
        if (event.repeat) return;
        event.preventDefault();
        goToQuestion(currentIndexRef.current + 1);
        return;
      }

      if (event.key === "ArrowLeft") {
        if (event.repeat) return;
        event.preventDefault();
        goToQuestion(currentIndexRef.current - 1);
        return;
      }

      if (event.repeat) return;

      const lowerKey = event.key.toLowerCase();

      // Number keys 1-9 select the corresponding option
      if (/^[1-9]$/.test(lowerKey)) {
        const optionIndex = Number(lowerKey) - 1;
        if (optionIndex < options.length) {
          event.preventDefault();
          chooseAnswer(currentQuestion.id, options[optionIndex].id);
        }
        return;
      }

      // Letter keys A-Z select the corresponding option
      if (/^[a-z]$/.test(lowerKey)) {
        const optionIndex = lowerKey.charCodeAt(0) - 97;
        if (optionIndex < options.length) {
          event.preventDefault();
          chooseAnswer(currentQuestion.id, options[optionIndex].id);
          return;
        }
        if (lowerKey === "f" && options.length < 6) {
          event.preventDefault();
          toggleFlag(currentQuestion.id);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    chooseAnswer,
    currentQuestion,
    goToQuestion,
    loading,
    showModal,
    submitting,
    toggleFlag,
  ]);

  const submitQuiz = async () => {
    try {
      setSubmitting(true);
      setError("");
      const result = await practiceTestApi.submit(quizId, {
        userId: currentUserId,
        timeSpentSeconds: timeSpentRef.current,
        answers: answersRef.current,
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

  // Loading / error
  if (loading)
    return (
      <div className="student-state text-sm text-slate-500 dark:text-slate-400">
        Loading quiz...
      </div>
    );
  if (error && !test)
    return (
      <div className="student-state p-7">
        <div className="error-message mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
        <button
          onClick={() => navigate("/student/practice-tests")}
          className="rounded-xl bg-indigo-600 px-5 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-indigo-500"
        >
          Back to tests
        </button>
      </div>
    );
  if (!currentQuestion)
    return (
      <div className="student-state text-sm text-slate-500 dark:text-slate-400">
        This quiz has no questions.
      </div>
    );

  const currentOptions = currentQuestion.options || [];
  const isCurrentFlagged = Boolean(flagged[currentQuestion.id]);
  const maxLetterLabel =
    currentOptions.length > 0 ? getOptionLabel(currentOptions.length - 1) : "A";
  const shortcutLetterHint =
    currentOptions.length > 1 ? `A–${maxLetterLabel}` : "A";
  const shortcutNumberHint =
    currentOptions.length > 1 ? `1–${Math.min(currentOptions.length, 9)}` : "1";

  return (
    <div className="min-h-[calc(100vh-64px)] bg-slate-50 antialiased dark:bg-slate-950">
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

      {/* Sub-topbar */}
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-6 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">
            Practice Test
          </p>
          <h1 className="truncate text-[13px] font-semibold text-slate-900 dark:text-slate-100">
            {test.title}
          </h1>
        </div>

        {/* Answered Progress */}
        <div className="mx-2 flex min-w-[180px] max-w-md flex-1 items-center gap-3 md:mx-6">
          <span className="flex-shrink-0 text-[12px] font-semibold tabular-nums text-indigo-600 dark:text-indigo-300">
            {answeredCount}/{questions.length}
          </span>
          <div
            role="progressbar"
            aria-label="Answered progress"
            aria-valuemin={0}
            aria-valuemax={questions.length}
            aria-valuenow={answeredCount}
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
          >
            <div
              className="h-full rounded-full bg-indigo-600 transition-all duration-300 dark:bg-indigo-400"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <span className="hidden flex-shrink-0 text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400 sm:inline">
            {progressPercent}% answered
          </span>
        </div>

        {/* Timer + Finish */}
        <div className="flex flex-shrink-0 items-center gap-3">
          <div
            className={`flex items-center gap-1.5 rounded-[10px] border px-2.5 py-1.5 text-[13px] font-semibold tabular-nums ${
              isUrgent
                ? "border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
                : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200"
            }`}
          >
            <Clock className="h-3.5 w-3.5" strokeWidth={2.2} />
            <span>
              {minutes}:{secs}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="rounded-[10px] border border-indigo-200 bg-indigo-50 px-4 py-1.5 text-[13px] font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 dark:border-indigo-400/40 dark:bg-indigo-500/15 dark:text-indigo-200 dark:hover:bg-indigo-500/25"
          >
            Finish
          </button>
        </div>
      </div>

      {error && (
        <div className="error-message mx-6 mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Main content */}
      <div className="mx-auto flex max-w-6xl flex-col gap-5 p-6 lg:flex-row lg:items-start">
        {/* Question card */}
        <section className="flex min-w-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex-1 p-6 sm:p-7">
            {/* Header row: Question badge + Flag action */}
            <div className="mb-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center rounded-[7px] border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-indigo-700 dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-300">
                  Question {currentIndex + 1} of {questions.length}
                </span>
                {hasAnswer(answers[currentQuestion.id]) && (
                  <span className="inline-flex items-center gap-1 rounded-[7px] border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                    <Check className="h-3 w-3" strokeWidth={2.5} />
                    Saved
                  </span>
                )}
              </div>

              <button
                type="button"
                aria-label="Flag question"
                aria-pressed={isCurrentFlagged}
                title={
                  isCurrentFlagged ? "Remove flag (F)" : "Flag question for review (F)"
                }
                onClick={() => toggleFlag(currentQuestion.id)}
                className={`inline-flex items-center gap-1.5 rounded-[9px] border px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                  isCurrentFlagged
                    ? "border-rose-300 bg-rose-50 text-rose-600 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25"
                    : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700/80 dark:bg-slate-800/60 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-white"
                }`}
              >
                <Flag
                  className="h-3.5 w-3.5"
                  fill={isCurrentFlagged ? "currentColor" : "none"}
                  strokeWidth={2}
                />
                <span>{isCurrentFlagged ? "Flagged" : "Flag"}</span>
              </button>
            </div>

            {/* Question stem */}
            <h2 className="mb-6 max-w-[74ch] text-[17px] font-semibold leading-[1.6] tracking-[-0.01em] text-slate-900 dark:text-slate-100">
              {currentQuestion.question}
            </h2>

            {/* Options */}
            <div
              role="radiogroup"
              aria-label={`Options for question ${currentIndex + 1}`}
              className="flex flex-col gap-2.5"
            >
              {currentOptions.map((option, optionIndex) => {
                const selected = answers[currentQuestion.id] === option.id;
                const letter = getOptionLabel(optionIndex);
                const numberKey = optionIndex < 9 ? String(optionIndex + 1) : null;

                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => chooseAnswer(currentQuestion.id, option.id)}
                    className={`group flex w-full items-center gap-3.5 rounded-[12px] border px-4 py-3.5 text-left text-[14px] leading-[1.55] transition-colors duration-150 ${
                      selected
                        ? "border-indigo-500 bg-indigo-50/85 text-slate-900 shadow-[0_0_0_1px_rgba(99,102,241,0.22)] dark:border-indigo-400 dark:bg-indigo-500/15 dark:text-white dark:shadow-[0_0_0_1px_rgba(129,140,248,0.25)]"
                        : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-slate-50 dark:border-slate-700/80 dark:bg-slate-950/50 dark:text-slate-200 dark:hover:border-indigo-400/60 dark:hover:bg-slate-800/70"
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-[8px] border text-[12px] font-bold transition-colors ${
                        selected
                          ? "border-indigo-600 bg-indigo-600 text-white dark:border-indigo-400 dark:bg-indigo-500"
                          : "border-slate-200 bg-slate-100 text-slate-600 group-hover:border-indigo-300 group-hover:bg-indigo-50 group-hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:group-hover:border-indigo-400/50 dark:group-hover:bg-indigo-500/15 dark:group-hover:text-indigo-200"
                      }`}
                    >
                      {letter}
                    </span>

                    <span
                      className={`min-w-0 flex-1 ${
                        selected ? "font-medium" : "font-normal"
                      }`}
                    >
                      {option.content}
                    </span>

                    {selected ? (
                      <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white dark:bg-indigo-500">
                        <Check className="h-3 w-3" strokeWidth={3} />
                      </span>
                    ) : (
                      numberKey && (
                        <kbd className="hidden h-5 min-w-[20px] flex-shrink-0 items-center justify-center rounded-[5px] border border-slate-200 bg-slate-50 px-1.5 font-sans text-[11px] font-medium text-slate-400 transition-colors group-hover:border-indigo-200 group-hover:text-indigo-500 dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-400 dark:group-hover:border-indigo-400/40 dark:group-hover:text-indigo-300 sm:inline-flex">
                          {numberKey}
                        </kbd>
                      )
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Nav buttons + keyboard hint */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-6 py-4 dark:border-slate-800 sm:px-7">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => goToQuestion(currentIndex - 1)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-[13px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800 dark:disabled:hover:bg-slate-800/70"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={2.2} />
              Previous
            </button>

            <div className="hidden items-center gap-2.5 text-[11px] text-slate-500 dark:text-slate-400 md:flex">
              <Keyboard className="h-3.5 w-3.5 opacity-75" />
              <span className="inline-flex items-center gap-1">
                <kbd className="rounded-[5px] border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {shortcutLetterHint}
                </kbd>
                <span>/</span>
                <kbd className="rounded-[5px] border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {shortcutNumberHint}
                </kbd>
                <span>Select</span>
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="inline-flex items-center gap-1">
                <kbd className="inline-flex h-[18px] w-[18px] items-center justify-center rounded-[5px] border border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <ArrowLeft className="h-2.5 w-2.5" strokeWidth={2.5} />
                </kbd>
                <kbd className="inline-flex h-[18px] w-[18px] items-center justify-center rounded-[5px] border border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <ArrowRight className="h-2.5 w-2.5" strokeWidth={2.5} />
                </kbd>
                <span>Navigate</span>
              </span>
              {currentOptions.length < 6 && (
                <>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="inline-flex items-center gap-1">
                    <kbd className="rounded-[5px] border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      F
                    </kbd>
                    <span>Flag</span>
                  </span>
                </>
              )}
            </div>

            {currentIndex === questions.length - 1 ? (
              <button
                type="button"
                onClick={() => setShowModal(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-indigo-500"
              >
                Submit Quiz
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goToQuestion(currentIndex + 1)}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-indigo-500"
              >
                Next
                <ArrowRight className="h-4 w-4" strokeWidth={2.2} />
              </button>
            )}
          </div>
        </section>

        {/* Question Map */}
        <aside className="w-full flex-shrink-0 rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:sticky lg:top-[76px] lg:w-[296px]">
          <div className="p-5 pb-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">
                Question Map
              </h2>
              <span className="rounded-[7px] bg-slate-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {answeredCount}/{questions.length}
              </span>
            </div>

            {/* Compact completion bar */}
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300 dark:bg-emerald-400"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            {/* Summary stats */}
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-[10px] border border-slate-100 bg-slate-50 px-2 py-1.5 dark:border-slate-800 dark:bg-slate-950/60">
                <p className="text-[13px] font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {answeredCount}
                </p>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  Answered
                </p>
              </div>
              <div className="rounded-[10px] border border-slate-100 bg-slate-50 px-2 py-1.5 dark:border-slate-800 dark:bg-slate-950/60">
                <p className="text-[13px] font-bold tabular-nums text-slate-700 dark:text-slate-200">
                  {unansweredCount}
                </p>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  Left
                </p>
              </div>
              <div className="rounded-[10px] border border-slate-100 bg-slate-50 px-2 py-1.5 dark:border-slate-800 dark:bg-slate-950/60">
                <p className="text-[13px] font-bold tabular-nums text-rose-600 dark:text-rose-400">
                  {flaggedCount}
                </p>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  Flagged
                </p>
              </div>
            </div>

            {/* Filter tabs */}
            <div className="mt-3 grid grid-cols-3 gap-1 rounded-[10px] bg-slate-100 p-1 dark:bg-slate-800/80">
              {[
                { key: "all", label: "All" },
                { key: "unanswered", label: "Left" },
                { key: "flagged", label: "Flagged" },
              ].map((tab) => {
                const active = mapFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setMapFilter(tab.key)}
                    className={`rounded-[7px] px-2 py-1 text-[11px] font-semibold transition-colors ${
                      active
                        ? "bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100"
                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Grid */}
          <div className="max-h-[340px] overflow-y-auto px-5 pb-4">
            {filteredQuestions.length === 0 ? (
              <p className="rounded-[10px] border border-dashed border-slate-200 px-3 py-6 text-center text-[12px] text-slate-500 dark:border-slate-700/80 dark:text-slate-400">
                {mapFilter === "flagged"
                  ? "No flagged questions yet."
                  : "All questions answered."}
              </p>
            ) : (
              <div className="grid grid-cols-5 gap-2">
                {filteredQuestions.map(({ q, index }) => {
                  const isAnswered = hasAnswer(answers[q.id]);
                  const isCurrent = index === currentIndex;
                  const isFlaggedQ = Boolean(flagged[q.id]);

                  let tileClasses =
                    "bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 dark:bg-slate-800/65 dark:text-slate-200 dark:border-slate-700/80 dark:hover:bg-slate-800 dark:hover:border-slate-500";
                  if (isCurrent && isAnswered) {
                    tileClasses =
                      "bg-emerald-50 text-emerald-800 border-2 border-indigo-500 ring-2 ring-indigo-500/20 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-indigo-400 dark:ring-indigo-400/25";
                  } else if (isCurrent) {
                    tileClasses =
                      "bg-indigo-50 text-indigo-700 border-2 border-indigo-500 ring-2 ring-indigo-500/20 dark:bg-indigo-500/20 dark:text-indigo-100 dark:border-indigo-400 dark:ring-indigo-400/25";
                  } else if (isAnswered) {
                    tileClasses =
                      "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/40 dark:hover:bg-emerald-500/25";
                  }

                  return (
                    <button
                      key={q.id}
                      type="button"
                      aria-label={`Question ${index + 1}${isAnswered ? ", answered" : ", unanswered"}${isFlaggedQ ? ", flagged" : ""}`}
                      aria-current={isCurrent ? "step" : undefined}
                      onClick={() => goToQuestion(index)}
                      className={`relative flex aspect-square w-full items-center justify-center rounded-[10px] text-[12px] font-semibold tabular-nums transition-colors duration-150 ${tileClasses}`}
                    >
                      {index + 1}
                      {isFlaggedQ && (
                        <span
                          aria-hidden="true"
                          className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Legend + quick action */}
          <div className="border-t border-slate-100 px-5 py-3.5 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[3px] border border-slate-300 bg-slate-100 dark:border-slate-600 dark:bg-slate-800" />
                Left
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[3px] border border-emerald-300 bg-emerald-100 dark:border-emerald-500/50 dark:bg-emerald-500/25" />
                Answered
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[3px] border-2 border-indigo-500 bg-indigo-50 dark:border-indigo-400 dark:bg-indigo-500/25" />
                Current
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                Flagged
              </span>
            </div>

            {unansweredCount > 0 && (
              <button
                type="button"
                onClick={jumpToNextUnanswered}
                className="mt-3 w-full rounded-[10px] border border-slate-200 bg-slate-50 px-3 py-1.5 text-[12px] font-semibold text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:border-indigo-400/50 dark:hover:bg-indigo-500/15 dark:hover:text-indigo-200"
              >
                Jump to next unanswered
              </button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

export default StudentQuizTakingPage;
