import React from 'react';

// Bắt lỗi xảy ra trong lúc render / lifecycle của cây component con, để một
// trang lỗi không làm React unmount toàn bộ app thành trang trắng.
// Lưu ý phạm vi: KHÔNG bắt được lỗi trong event handler, promise hay setTimeout
// - những chỗ đó phải tự try/catch hoặc .catch().
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error("ErrorBoundary caught:", error, info);
    this.setState({ error, info });
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-10 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm my-auto mx-auto max-w-lg">
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-slate-100 mb-2">Something went wrong</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
            This page encountered an issue while loading. Try reloading or return to Home.
          </p>
          {this.state.error && (
            <div className="mb-6 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 rounded-xl text-left">
              <p className="text-xs font-mono text-red-600 dark:text-red-300 break-all">
                {String(this.state.error.message || this.state.error)}
              </p>
            </div>
          )}
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-all shadow-md hover:shadow-lg"
            >
              Reload page
            </button>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, error: null });
                window.location.href = "/student/home";
              }}
              className="px-5 py-2.5 text-sm font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-all"
            >
              Go to Home
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
