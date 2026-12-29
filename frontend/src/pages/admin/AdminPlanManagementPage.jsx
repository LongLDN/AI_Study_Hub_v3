import AdminPageHeader from '../../components/admin/AdminPageHeader';
import SubscriptionSettings from '../../components/admin/SubscriptionSettings';

export default function AdminPlanManagementPage() {
  return <div className="admin-page plan-page">
    <AdminPageHeader title="Plan Management" description="Manage plan details, versions, and who receives each update." />
    <SubscriptionSettings />
  </div>;
}
