export default function AdminTable({ className, children }) {
  return (
    <div className="admin-table-wrapper">
      <table className={className}>{children}</table>
    </div>
  );
}
