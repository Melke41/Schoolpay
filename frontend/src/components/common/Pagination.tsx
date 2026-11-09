interface PaginationProps {
  page: number;           // current page (0-based)
  totalPages: number;
  totalElements: number;
  size: number;
  onPageChange: (page: number) => void;
  isLoading?: boolean;
}

const Pagination = ({
  page,
  totalPages,
  totalElements,
  size,
  onPageChange,
  isLoading = false,
}: PaginationProps) => {

  if (totalPages <= 1) return null;

  const start = page * size + 1;
  const end = Math.min((page + 1) * size, totalElements);

  return (
    <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100">
      
      {/* Count */}
      <p className="text-sm text-gray-500">
        Showing {start}–{end} of {totalElements}
      </p>

      {/* Controls */}
      <div className="flex items-center gap-1">
        {/* First page */}
        <button
          type="button"
          onClick={() => onPageChange(0)}
          disabled={page === 0 || isLoading}
          className="p-1.5 rounded-lg text-gray-500 [@media(hover:hover)]:hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed text-xs transition-[background-color,color,transform] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer"
          title="First page"
        >
          ««
        </button>

        {/* Previous */}
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page === 0 || isLoading}
          className="px-3 py-1.5 rounded-lg text-sm text-gray-600 [@media(hover:hover)]:hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-[background-color,color,transform] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer"
        >
          ‹ Prev
        </button>

        {/* Page numbers */}
        {getPageNumbers(page, totalPages).map((pageNum, index) => (
          pageNum === -1 ? (
            <span key={`ellipsis-${index}`} className="px-2 text-gray-400">
              …
            </span>
          ) : (
            <button
              type="button"
              key={pageNum}
              onClick={() => onPageChange(pageNum)}
              disabled={isLoading}
              className={`w-8 h-8 rounded-lg text-sm font-medium disabled:cursor-not-allowed transition-[background-color,color,transform] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer ${
                pageNum === page
                  ? 'bg-[#46319B] text-white shadow-xs'
                  : 'text-gray-600 [@media(hover:hover)]:hover:bg-gray-100'
              }`}
            >
              {pageNum + 1}
            </button>
          )
        ))}

        {/* Next */}
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages - 1 || isLoading}
          className="px-3 py-1.5 rounded-lg text-sm text-gray-600 [@media(hover:hover)]:hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-[background-color,color,transform] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer"
        >
          Next ›
        </button>

        {/* Last page */}
        <button
          type="button"
          onClick={() => onPageChange(totalPages - 1)}
          disabled={page >= totalPages - 1 || isLoading}
          className="p-1.5 rounded-lg text-gray-500 [@media(hover:hover)]:hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed text-xs transition-[background-color,color,transform] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer"
          title="Last page"
        >
          »»
        </button>
      </div>
    </div>
  );
};

// Generate page numbers with ellipsis
function getPageNumbers(
  current: number, 
  total: number
): number[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i);
  }

  const pages: number[] = [];

  // Always show first page
  pages.push(0);

  // Ellipsis after first?
  if (current > 3) pages.push(-1);

  // Pages around current
  const start = Math.max(1, current - 1);
  const end = Math.min(total - 2, current + 1);
  for (let i = start; i <= end; i++) {
    pages.push(i);
  }

  // Ellipsis before last?
  if (current < total - 4) pages.push(-1);

  // Always show last page
  pages.push(total - 1);

  return pages;
}

export default Pagination;
export { Pagination };
