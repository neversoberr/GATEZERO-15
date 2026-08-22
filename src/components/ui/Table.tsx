import { type ReactNode } from 'react';
import { cn } from '@/lib/utils';

// Terminal data table with optional empty state.
export function Table({
  headers,
  children,
  empty,
  className,
}: {
  headers: string[];
  children: ReactNode;
  empty?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('overflow-x-auto', className)}>
      <table className="table-terminal">
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
      {empty ? <div className="border border-t-0 border-muted px-4 py-6 text-center text-xs text-fgdim">{empty}</div> : null}
    </div>
  );
}
