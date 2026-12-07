/** Brand spinner. CSS delays it, so quick loads show nothing at all. */
export function Loader({ page = false }: { page?: boolean }) {
  return (
    <div className={`loader${page ? ' loader--page' : ''}`} role="status">
      <span className="loader__ring" aria-hidden="true" />
      <span className="sr-only">جارٍ التحميل</span>
    </div>
  );
}
