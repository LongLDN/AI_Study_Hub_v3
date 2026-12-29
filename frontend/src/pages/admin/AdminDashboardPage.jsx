import { useEffect, useState } from 'react';
import AdminMetricCard from '../../components/admin/AdminMetricCard';
import { ClipboardList, Files, Users, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import AdminPageHeader from '../../components/admin/AdminPageHeader';
import { adminService } from '../../services/adminService';

function AdminDashboardPage() {
  const [period, setPeriod] = useState(30);
  const [dashboard, setDashboard] = useState({
    stats: {
      totalUsers: 0,
      newUsersThisMonth: 0,
      totalRevenue: 0,
      plusRevenue: 0,
      proRevenue: 0,
      totalDocuments: 0,
      totalSizeMb: 0,
      approvedDocuments: 0,
      pendingDocuments: 0,
      totalPracticeTests: 0,
      pendingReviews: 0,
    },
    planDistribution: [],
    recentDocuments: [],
    uploadActivity: [],
  });
  const [error, setError] = useState('');

  // SVG Chart Dimensions
  const chartWidth = 640;
  const chartHeight = 220;
  const chartPadding = { top: 18, right: 20, bottom: 38, left: 42 };
  const circumference = 2 * Math.PI * 60;

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        setError('');
        const data = await adminService.getDashboard();
        setDashboard(data);
      } catch (err) {
        setError(err.message || 'Could not load dashboard.');
      }
    };

    loadDashboard();
  }, []);

  const stats = dashboard.stats;
  const plans = dashboard.planDistribution || [];
  const total = plans.reduce((sum, row) => sum + Number(row.total), 0);
  const colors = ['#6455df', '#15a594', '#ee9445', '#4686df', '#ce64a3'];
  let offset = 0;
  const distribution = plans.map(row => {
    const share = total ? Number(row.total) / total : 0;
    const start = offset;
    offset += share;
    return { ...row, share, start };
  });

  const formatNumber = (value) => new Intl.NumberFormat('en-US').format(value || 0);
  const formatCurrency = (value) => new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value || 0);
  const formatSize = (value) => `${Number(value || 0).toFixed(1)} MB`;

  const formatLocalDate = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };
  const formatChartLabel = (dateValue) => {
    if (!dateValue) return '';
    const [, month, day] = String(dateValue).slice(0, 10).split('-');
    return day && month ? `${day}/${month}` : String(dateValue);
  };
  const makeEmptyUploadActivity = () => Array.from({ length: 30 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (29 - index));
    const isoDate = formatLocalDate(date);
    return { date: isoDate, label: formatChartLabel(isoDate), uploads: 0, totalBytes: 0 };
  });
  const recentDashboardDocuments = Array.isArray(dashboard.recentDocuments) ? dashboard.recentDocuments.slice(0, 3) : [];
  const uploadActivity = Array.isArray(dashboard.uploadActivity) ? dashboard.uploadActivity : [];
  const chartData = (uploadActivity.length > 0 ? uploadActivity : makeEmptyUploadActivity()).slice(-period).map(item => ({
    ...item,
    label: formatChartLabel(item.date) || item.label,
  }));
  const maxUploads = Math.max(1, ...chartData.map(item => Number(item.uploads || 0)));
  const plotWidth = chartWidth - chartPadding.left - chartPadding.right;
  const plotHeight = chartHeight - chartPadding.top - chartPadding.bottom;
  const pointFor = (item, index) => {
    const x = chartPadding.left + (chartData.length === 1 ? plotWidth / 2 : (index / (chartData.length - 1)) * plotWidth);
    const y = chartPadding.top + plotHeight - (Number(item.uploads || 0) / maxUploads) * plotHeight;
    return { x, y };
  };
  const chartPoints = chartData.map(pointFor);
  const linePath = chartPoints.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
  const areaPath = `${linePath} L ${chartPoints.at(-1)?.x || chartPadding.left} ${chartPadding.top + plotHeight} L ${chartPoints[0]?.x || chartPadding.left} ${chartPadding.top + plotHeight} Z`;
  const labelIndexes = chartData
    .map((_, index) => index)
    .filter((index) => index === 0 || index === chartData.length - 1 || (index % (period === 7 ? 2 : 7) === 0 && index < chartData.length - 2));
  const yAxisValues = [...new Set([0, Math.ceil(maxUploads / 2), maxUploads])].sort((a, b) => a - b);
  const totalUploadsInRange = chartData.reduce((sum, item) => sum + Number(item.uploads || 0), 0);
  const totalUploadMbInRange = chartData.reduce((sum, item) => sum + Number(item.totalBytes || 0), 0) / 1048576;

  return (
    <div className="admin-page">
      <AdminPageHeader title="Home" description="Platform activity and subscriptions" />
      {error && <div className="error-message admin-conversations-error" role="alert">{error}</div>}

      <div className="admin-metrics">
        <AdminMetricCard label="Total Users" value={formatNumber(stats.totalUsers)} icon={Users} tone="blue" to="/admin/users">
          <p>{formatNumber(stats.newUsersThisMonth)} new in the last 30 days</p>
        </AdminMetricCard>
        <AdminMetricCard label="Total Revenue" value={formatCurrency(stats.totalRevenue)} icon={Wallet} to="/admin/payments">
          <p>Plus {formatCurrency(stats.plusRevenue)} · Pro {formatCurrency(stats.proRevenue)}</p>
        </AdminMetricCard>
        <AdminMetricCard label="Uploaded Docs" value={formatNumber(stats.totalDocuments)} icon={Files} tone="green" to="/admin/documents">
          <p>{formatSize(stats.totalSizeMb)} stored</p>
        </AdminMetricCard>
        <AdminMetricCard label="Practice Tests" value={formatNumber(stats.totalPracticeTests)} icon={ClipboardList} tone="orange" to="/admin/practice-tests">
          <p>{formatNumber(stats.pendingReviews)} pending reviews</p>
        </AdminMetricCard>
      </div>

      <div className="admin-overview">
        {/* File Upload Activity */}
        <div className="admin-chart-card">
          <div className="admin-chart-card-header">
            <div>
              <h3>File Upload Activity</h3>
              <p className="admin-chart-summary">
                {formatNumber(totalUploadsInRange)} uploads · {formatSize(totalUploadMbInRange)}
              </p>
            </div>
            <select className="admin-period" aria-label="Upload period" value={period} onChange={e => setPeriod(Number(e.target.value))}>
              <option value="7">Last 7 days</option><option value="30">Last 30 days</option>
            </select>
          </div>
          <div className="admin-chart-content">
            <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="activity-chart-svg" role="img" aria-label="Daily uploads">
              <defs>
                <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgba(93, 84, 234, 0.18)" />
                  <stop offset="100%" stopColor="rgba(93, 84, 234, 0)" />
                </linearGradient>
              </defs>
              {/* Grid Lines */}
              {yAxisValues.map((value) => {
                const ratio = value / maxUploads;
                const y = chartPadding.top + plotHeight - ratio * plotHeight;
                return (
                  <g key={value}>
                    <line x1={chartPadding.left} y1={y} x2={chartWidth - chartPadding.right} y2={y} stroke="var(--dark-border, #f1f0f5)" strokeWidth="1" />
                    <text x={chartPadding.left - 10} y={y + 4} textAnchor="end" fontSize="10" fill="var(--dark-muted, #8c8a9e)">
                      {value}
                    </text>
                  </g>
                );
              })}
              <path d={areaPath} fill="url(#chartGrad)" />
              <path d={linePath} fill="none" stroke="#5d54ea" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
              {chartPoints.map((point, index) => {
                const item = chartData[index];
                const uploads = Number(item.uploads || 0);
                return uploads > 0 ? (
                  <g key={item.date || index}>
                    <circle cx={point.x} cy={point.y} r="4.5" fill="#ffffff" stroke="#5d54ea" strokeWidth="3" />
                    <title>{`${formatChartLabel(item.date) || item.label}: ${uploads} uploads - ${formatSize(Number(item.totalBytes || 0) / 1048576)}`}</title>
                  </g>
                ) : null;
              })}
              {labelIndexes.map((index) => {
                const point = chartPoints[index];
                const item = chartData[index];
                return (
                  <text key={`${item.label}-${index}`} x={point.x} y={chartHeight - 10} textAnchor="middle" fontSize="10" fill="var(--dark-muted, #8c8a9e)">
                    {item.label}
                  </text>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Subscription Plan */}
        <div className="admin-bottom-card">
          <div className="admin-bottom-card-header">
            <h3>Subscription Plan</h3>
            <Link to="/admin/plans" className="admin-card-link">View Details</Link>
          </div>
          <div className="subscription-plan-content">
            <div className="donut-chart-wrapper">
              <svg viewBox="0 0 160 160" width="150" height="150" role="img" aria-label="Users by plan" className="donut-chart-svg">
                <circle cx="80" cy="80" r="60" fill="none" stroke="var(--admin-line)" strokeWidth="18" />
                {distribution.map(({plan, share, start}, i) => <circle key={plan} cx="80" cy="80" r="60" fill="none"
                  stroke={colors[i % colors.length]} strokeWidth="18" strokeDasharray={[share * circumference, circumference].join(" ")}
                  strokeDashoffset={-start * circumference} transform="rotate(-90 80 80)"><title>{plan}</title></circle>)}
                <text x="80" y="86" textAnchor="middle" fontWeight="700" fontSize="18" fill="currentColor">{formatNumber(total)}</text>
              </svg>
            </div>
            <div className="donut-legend">
              {!total && <p>No subscriptions yet.</p>}
              {distribution.map(({plan, total, share}, i) => <div key={plan} className="legend-item">
                <span className="legend-color-dot" style={{background:colors[i % colors.length]}} />
                <span className="legend-label">{plan} · {formatNumber(total)}</span>
                <span className="legend-percent">{(share * 100).toFixed(1)}%</span>
              </div>)}
            </div>
          </div>
        </div>
      </div>

      <div className="admin-overview">
        <div className="admin-bottom-card">
          <div className="admin-bottom-card-header">
            <h3>File Upload History</h3>
            <Link to="/admin/documents" className="admin-card-link">View All</Link>
          </div>
          <div className="admin-table-wrapper">
            <table className="admin-history-table">
              <thead>
                <tr>
                  <th>FILE NAME</th>
                  <th>USER</th>
                  <th>TIME</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {recentDashboardDocuments.map((doc, index) => (
                  <tr key={index}>
                    <td>
                      <div className="file-name-cell">
                        <svg className="file-icon" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#7c3aed" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
                          <path d="M14 2v4a2 2 0 0 0 2 2h4" />
                        </svg>
                        <span>{doc.title}</span>
                      </div>
                    </td>
                    <td className="text-gray">{doc.user}</td>
                    <td className="text-gray">{doc.time}</td>
                    <td>
                      <span className={`status-badge ${doc.status === 'Approved' ? 'status-success' : ''}`}>{doc.status}</span>
                    </td>
                  </tr>
                ))}
                {!recentDashboardDocuments.length && (
                  <tr><td colSpan={4} className="dm-empty">No recent uploads.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="admin-bottom-card">
          <div className="admin-bottom-card-header"><h3>Document visibility</h3><Link className="admin-card-link" to="/admin/documents">View details</Link></div>
          {(() => {
            const totalDocs = Number(stats.totalDocuments || 0);
            const publicDocs = Number(stats.approvedDocuments || 0);
            const pendingDocs = Number(stats.pendingDocuments || 0);
            const otherDocs = Math.max(0, totalDocs - publicDocs - pendingDocs);
            const rows = [
              { label: 'Public', count: publicDocs, color: '#15a594' },
              { label: 'Awaiting review', count: pendingDocs, color: '#ee9445' },
              { label: 'Other', count: otherDocs, color: '#6455df' },
            ];
            return (
              <div className="admin-doc-visibility">
                <div className="admin-doc-stack" role="img" aria-label="Document visibility breakdown">
                  {totalDocs > 0 && rows.filter(r => r.count > 0).map(r => (
                    <span
                      key={r.label}
                      style={{ width: `${(r.count / totalDocs) * 100}%`, background: r.color }}
                      title={`${r.label}: ${formatNumber(r.count)} (${((r.count / totalDocs) * 100).toFixed(1)}%)`}
                    />
                  ))}
                </div>
                <div className="admin-table-wrapper">
                  <table className="admin-history-table admin-doc-table">
                    <thead>
                      <tr>
                        <th>STATUS</th>
                        <th className="text-right">DOCS</th>
                        <th className="text-right">SHARE</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map(row => {
                        const pct = totalDocs ? (row.count / totalDocs) * 100 : 0;
                        return (
                          <tr key={row.label}>
                            <td>
                              <span className="admin-doc-status">
                                <span className="legend-color-dot" style={{ background: row.color }} />
                                <span>{row.label}</span>
                              </span>
                            </td>
                            <td className="admin-doc-num">{formatNumber(row.count)}</td>
                            <td className="admin-doc-num text-gray">{pct.toFixed(1)}%</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td>Total</td>
                        <td className="admin-doc-num">{formatNumber(totalDocs)}</td>
                        <td className="admin-doc-num">{totalDocs ? '100.0%' : '0.0%'}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}

export default AdminDashboardPage;
