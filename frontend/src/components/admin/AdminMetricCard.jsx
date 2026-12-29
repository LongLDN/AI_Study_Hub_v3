import { Link } from 'react-router-dom';

export default function AdminMetricCard({ label, value, icon: Icon, tone = 'purple', suffix, to, children }) {
  const content = (
    <>
      <div className="admin-metric-head">
        <span>{label}</span>
        {Icon && <span className={`admin-metric-icon ${tone}`}><Icon size={17} aria-hidden="true" /></span>}
      </div>
      <div className={`admin-metric-value${String(value).length > 8 || suffix ? ' long' : ''}`}>
        {value}{suffix && <small> {suffix}</small>}
      </div>
      {children}
    </>
  );

  if (to) {
    return (
      <Link to={to} className="admin-metric admin-metric-link">
        {content}
      </Link>
    );
  }

  return <div className="admin-metric">{content}</div>;
}
