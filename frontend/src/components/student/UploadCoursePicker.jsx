import { useId } from "react";
import { Check, Sparkles } from "lucide-react";

function courseLabel(course) {
  return course.subjectCode || course.code || course.subjectName;
}

export default function UploadCoursePicker({
  courses, selected, suggestions, autoSelectId, onSelect, loading, hasFile, manual, disabled,
}) {
  const id = useId();
  const exact = autoSelectId != null;
  const matched = exact && autoSelectId === selected?.subjectId;

  return (
    <div className="flex flex-col gap-2 min-w-0">
      <label htmlFor={id} className="text-sm font-bold text-gray-800">Course</label>
      <select
        id={id}
        value={selected?.subjectId ?? ""}
        disabled={disabled || !courses.length}
        onChange={event => onSelect(Number(event.target.value))}
        className="min-w-0 w-full truncate px-3 py-3 border border-gray-200 bg-white rounded-xl text-sm text-gray-700 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-200"
      >
        <option value="" disabled>{loading ? "Loading courses..." : "Choose a course"}</option>
        {courses.map(course => (
          <option key={course.subjectId} value={course.subjectId} title={course.subjectName}>
            {courseLabel(course)}
          </option>
        ))}
      </select>
      <div aria-live="polite" className="text-xs text-gray-500">
        {!loading && !courses.length ? (
          <p className="error-message" role="alert">No courses available. Please try again later.</p>
        ) : matched ? (
          <p className="flex gap-1.5 items-center text-indigo-600">
            <Check size={15} aria-hidden="true" /> Matched {selected.subjectCode} in the file name or title.
          </p>
        ) : suggestions.length > 0 && !(exact && manual) ? (
          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 font-semibold text-indigo-600">
              <Sparkles size={14} aria-hidden="true" />
              {exact ? "A different course code was found" : "Suggested courses"}
            </p>
            {suggestions.map(({ course, reason }) => (
              <button
                key={course.subjectId}
                type="button"
                disabled={disabled}
                aria-pressed={selected?.subjectId === course.subjectId}
                onClick={() => onSelect(course.subjectId)}
                className="flex items-center gap-2 w-full text-left rounded-lg border border-indigo-100 bg-indigo-50 px-3 py-2 hover:border-indigo-400 aria-pressed:border-indigo-500"
              >
                <span className="flex-1 min-w-0">
                  <span className="block truncate font-semibold text-indigo-700">{courseLabel(course)}</span>
                  <span className="block truncate mt-0.5 text-gray-500">{reason}</span>
                </span>
                {selected?.subjectId === course.subjectId ? <Check size={16} className="shrink-0" aria-hidden="true" /> : (
                  <span className="font-semibold text-indigo-600">{selected ? "Switch" : "Select"}</span>
                )}
              </button>
            ))}
            {exact && selected && (
              <button type="button" disabled={disabled} onClick={() => onSelect(selected.subjectId)}
                className="font-semibold text-gray-700 hover:underline">
                Keep {selected.subjectCode || selected.subjectName}
              </button>
            )}
          </div>
        ) : !selected && !loading && (
          <p>{hasFile ? "No match found. Choose a course above." : "Choose a file or enter a title for suggestions."}</p>
        )}
      </div>
    </div>
  );
}
