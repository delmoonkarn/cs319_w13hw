import { pageNumbers } from '../lib/pagination';
import { Icon } from './Icon';

/** Previous / page numbers / next. Renders nothing when everything fits on one page. */
export function Pagination({ page, pageCount, onChange }: { page: number; pageCount: number; onChange: (page: number) => void }) {
  if (pageCount <= 1) return null;
  return (
    <nav aria-label="Pages" className="mt-8 flex justify-center">
      <div className="join">
        <button
          type="button"
          className="btn btn-sm join-item"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          aria-label="Previous page"
        >
          <Icon name="chevronLeft" className="size-4" />
        </button>
        {pageNumbers(page, pageCount).map((p, i) =>
          p === 'gap' ? (
            <span key={`gap-${i}`} className="btn btn-sm join-item pointer-events-none btn-disabled" aria-hidden>
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              className={`btn btn-sm join-item min-w-9 tabular-nums ${p === page ? 'btn-primary' : ''}`}
              aria-current={p === page ? 'page' : undefined}
              aria-label={`Page ${p}`}
              onClick={() => onChange(p)}
            >
              {p}
            </button>
          ),
        )}
        <button
          type="button"
          className="btn btn-sm join-item"
          disabled={page >= pageCount}
          onClick={() => onChange(page + 1)}
          aria-label="Next page"
        >
          <Icon name="chevronLeft" className="size-4 rotate-180" />
        </button>
      </div>
    </nav>
  );
}
