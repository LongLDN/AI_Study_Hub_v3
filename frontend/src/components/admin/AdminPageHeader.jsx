export default function AdminPageHeader({ title, description, children }) {
  return (
    <header className="admin-page-heading">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {children}
    </header>
  );
}
