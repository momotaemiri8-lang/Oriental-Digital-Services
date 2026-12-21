import { ChevronRight } from 'lucide-react';
import type { AppRoute, ServiceCategory } from '../../types';
import { buildPath } from '../../utils/router';

export interface BreadcrumbItem {
  label: string;
  route?: AppRoute;
  category?: ServiceCategory | 'all';
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  onNavigate: (
    route: AppRoute,
    options?: { category?: ServiceCategory | 'all' }
  ) => void;
}

export function Breadcrumbs({ items, onNavigate }: BreadcrumbsProps) {
  return (
    <nav aria-label="Breadcrumb" className="mb-8">
      <ol className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#A3A3A3]">
        <li>
          <a
            href="/"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
                e.preventDefault();
                onNavigate('home');
              }
            }}
            className="transition hover:text-white"
          >
            Home
          </a>
        </li>
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={`${item.label}-${idx}`} className="flex items-center gap-1.5">
              <ChevronRight className="h-3 w-3 text-white/25" aria-hidden="true" />
              {item.route && !isLast ? (
                <a
                  href={buildPath(item.route, { category: item.category })}
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate(item.route!, { category: item.category });
                    }
                  }}
                  className="transition hover:text-white"
                >
                  {item.label}
                </a>
              ) : (
                <span className="text-white" aria-current={isLast ? 'page' : undefined}>
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
