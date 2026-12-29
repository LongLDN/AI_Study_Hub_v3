import { useRef, useState } from "react";
import { FileUp, LockKeyhole } from "lucide-react";
import { documentApi } from "../../services/libraryApi";
import useUploadCourse from "../../hooks/useUploadCourse";
import UploadCoursePicker from "./UploadCoursePicker";
import UpgradePricingModal from "./UpgradePricingModal";
import { formatStorageBytes } from "../../utils/formatStorage";

function getCurrentUserId() {
  try {
    const user = JSON.parse(localStorage.getItem("user") || "{}");
    return Number(user.userId || user.id || 1);
  } catch {
    return 1;
  }
}

function parseStorageLimitError(message) {
  // Format: "STORAGE_LIMIT_REACHED:usedBytes:maxBytes:fileBytes"
  if (!message || !message.startsWith("STORAGE_LIMIT_REACHED:")) return null;
  const parts = message.split(":");
  const usedBytes = Number(parts[1]);
  const maxBytes = Number(parts[2]);
  const fileBytes = Number(parts[3]);
  return {
    usedBytes,
    maxBytes,
    fileBytes: Number.isFinite(fileBytes) ? fileBytes : 0,
    freeBytes: Math.max(maxBytes - usedBytes, 0),
  };
}

export default function LibraryUploadModal({ currentCourse, onClose, onUploaded }) {
  const userId = getCurrentUserId();
  const fileInput = useRef(null);
  const { file, pickFile, title, setTitle, quota, picker, subjectId, selected } =
    useUploadCourse(userId, currentCourse);
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState("");
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const limitInfo = parseStorageLimitError(error);

  const freeBytes = quota ? Math.max(quota.maxBytes - quota.usedBytes, 0) : null;
  // File PDF được lưu nguyên kích thước nên chặn được chắc chắn. Các định dạng khác
  // sẽ convert sang PDF ở server và thường co lại, nên chỉ cảnh báo — chặn ở client
  // sẽ từ chối nhầm file thật ra vẫn vừa chỗ.
  const isExactSize = Boolean(file) && /\.pdf$/i.test(file.name || "");
  const tooBig = Boolean(file) && freeBytes !== null && file.size > freeBytes;
  const blockUpload = tooBig && isExactSize;

  function handlePickFile(picked) {
    if (!picked || uploading) return;
    setError("");
    pickFile(picked);
  }

  async function handleUpload() {
    if (!file || !title.trim() || !subjectId || uploading || blockUpload) return;
    setUploading(true);
    setUploadPercent(0);
    setError("");
    try {
      // PRIVATE: toggle off.
      const newDoc = await documentApi.upload(
        file,
        title.trim(),
        subjectId,
        userId,
        "PRIVATE",
        setUploadPercent,
      );
      onUploaded?.(newDoc, selected);
      setUploading(false);
    } catch (err) {
      setUploading(false);
      const msg = err?.message || "Upload failed! Please try again.";
      setError(msg);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div role="dialog" aria-modal="true" aria-label="Upload Document"
        className="flex flex-col max-h-[94dvh] bg-white rounded-2xl w-full max-w-[540px] mx-4 shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between px-7 pt-7 pb-5 border-b border-gray-100">
          <div>
            <h2 className="text-2xl font-black text-gray-900 mb-1">
              Upload Document
            </h2>
            <p className="flex items-center gap-1.5 text-sm text-gray-500">
              <LockKeyhole size={14} aria-hidden="true" /> Private by default. You can request public access later.
            </p>
          </div>
          <button
            aria-label="Close"
            disabled={uploading}
            onClick={onClose}
            className="text-gray-400 hover:text-gray-700 transition-colors mt-1"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain px-7 py-5 flex flex-col gap-4">
          <button
            type="button"
            disabled={uploading}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handlePickFile(e.dataTransfer.files[0]);
            }}
            onClick={() => fileInput.current?.click()}
            className={
              "shrink-0 border-2 border-dashed rounded-2xl flex items-center cursor-pointer transition-all " +
              (file ? "gap-3 px-4 py-3 " : "flex-col gap-2 py-6 px-5 ") +
              (dragOver
                ? "border-indigo-400 bg-indigo-50"
                : "border-indigo-200 bg-indigo-50/40 hover:bg-indigo-50 hover:border-indigo-300")
            }
          >
            <span className="shrink-0 rounded-full p-3 bg-indigo-100 text-indigo-600">
              <FileUp size={file ? 20 : 26} aria-hidden="true" />
            </span>
            {file ? (
              <>
                <span className="min-w-0 flex-1 text-left">
                  <span title={file.name} className="block truncate text-sm font-bold text-indigo-700">{file.name}</span>
                  <span className="block text-xs text-gray-500 mt-0.5">{formatStorageBytes(file.size)}</span>
                </span>
                <span className="text-xs text-indigo-600 font-semibold">Change</span>
              </>
            ) : (
              <>
                <p className="text-[15px] font-semibold text-gray-800 text-center">
                  Drag and drop files here or{" "}
                  <span className="text-indigo-600 underline underline-offset-2">
                    click to browse
                  </span>
                </p>
                <p className="text-sm text-gray-400 text-center">
                  PDF, DOCX, PPTX, PNG, JPG (Max 50MB)
                </p>
              </>
            )}
          </button>
          <input
            ref={fileInput}
            type="file"
            disabled={uploading}
            className="hidden"
            accept=".pdf,.docx,.pptx,.png,.jpg,.jpeg"
            onChange={(e) => handlePickFile(e.target.files[0])}
          />

          {/* Title */}
          <div className="flex flex-col gap-2">
            <label htmlFor="upload-doc-title" className="text-sm font-bold text-gray-800">
              Document Title
            </label>
            <input
              type="text"
              id="upload-doc-title"
              disabled={uploading}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. DBI202 Slide Chapter 1"
              className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm text-gray-700 outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-200 transition-all"
            />
          </div>

          <UploadCoursePicker {...picker} disabled={uploading} />

          {tooBig && !limitInfo && (
            <div
              role="alert"
              className={
                "p-3 rounded-xl border " +
                (blockUpload
                  ? "bg-red-50 border-red-200"
                  : "bg-amber-50 border-amber-200")
              }
            >
              <p
                className={
                  "text-xs font-semibold " +
                  (blockUpload ? "text-red-600" : "text-amber-700")
                }
              >
                {blockUpload
                  ? `This file (${formatStorageBytes(file.size)}) is larger than the ${formatStorageBytes(freeBytes)} you have left.`
                  : `This file (${formatStorageBytes(file.size)}) is larger than the ${formatStorageBytes(freeBytes)} you have left. It is converted to PDF on upload and may still fit — you can try.`}
              </p>
            </div>
          )}

          {/* Storage limit error */}
          {limitInfo ? (
            <div role="alert" className="p-4 bg-amber-50 border border-amber-200 rounded-xl">
              <p className="text-sm font-bold text-amber-800 mb-1">
                Storage Limit Reached
              </p>
              <p className="text-xs text-amber-600 mb-3">
                You've used{" "}
                <span className="font-bold">
                  {formatStorageBytes(limitInfo.usedBytes)}
                </span>{" "}
                of your {formatStorageBytes(limitInfo.maxBytes)} storage quota.
                {limitInfo.fileBytes > 0 && (
                  <>
                    {" "}This file ({formatStorageBytes(limitInfo.fileBytes)})
                    exceeds the {formatStorageBytes(limitInfo.freeBytes)} you have
                    left.
                  </>
                )}{" "}
                Upgrade your plan to get more storage.
              </p>
              <div className="h-1.5 rounded-full bg-amber-200 overflow-hidden mb-3">
                <div
                  className="h-1.5 rounded-full bg-amber-500"
                  style={{
                    width: `${limitInfo.maxBytes > 0 ? Math.min((limitInfo.usedBytes / limitInfo.maxBytes) * 100, 100) : 0}%`,
                  }}
                />
              </div>
              <button
                type="button"
                onClick={() => setShowUpgradeModal(true)}
                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-lg transition-colors"
              >
                Upgrade Plan
              </button>
            </div>
          ) : error ? (
            <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-xl">
              <p className="error-message">{error}</p>
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 px-7 py-4 bg-gray-50 border-t border-gray-100">
          {quota && quota.maxBytes > 0 && (
            <span className="mr-auto text-xs text-gray-500">
              <strong>{formatStorageBytes(quota.usedBytes)}</strong> of {formatStorageBytes(quota.maxBytes)} used
            </span>
          )}
          <button
            onClick={onClose}
            disabled={uploading}
            className="text-sm font-semibold text-gray-500 hover:text-gray-800 transition-colors px-3 py-2"
          >
            Cancel
          </button>
          <button
            onClick={handleUpload}
            disabled={!file || !title.trim() || !subjectId || uploading || blockUpload}
            className="flex items-center gap-2 px-6 py-3 bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold rounded-full transition-colors"
          >
            {uploading
              ? uploadPercent >= 100
                ? "Processing..."
                : `Uploading ${uploadPercent}%`
              : "Upload"}
            {!uploading && (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
            )}
          </button>
        </div>
      </div>

      <UpgradePricingModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
      />
    </div>
  );
}
