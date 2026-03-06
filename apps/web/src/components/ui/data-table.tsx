'use client';

interface Column<T> {
  key: string;
  title: string;
  width?: string;
  render?: (value: any, row: T, index: number) => React.ReactNode;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  rowKey?: string | ((row: T, index: number) => string);
  emptyText?: string;
  className?: string;
}

export function DataTable<T extends Record<string, any>>({
  columns,
  data,
  rowKey = 'id',
  emptyText = '暂无数据',
  className = '',
}: DataTableProps<T>) {
  const getKey = (row: T, index: number) => {
    if (typeof rowKey === 'function') return rowKey(row, index);
    return row[rowKey] ?? String(index);
  };

  return (
    <div className={`overflow-x-auto ${className}`}>
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-gray-50/50 text-gray-500 text-xs">
            {columns.map((col) => (
              <th key={col.key} className="text-left py-3 px-4 font-medium" style={col.width ? { width: col.width } : {}}>
                {col.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {data.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="text-center py-12 text-gray-400">{emptyText}</td>
            </tr>
          ) : (
            data.map((row, idx) => (
              <tr key={getKey(row, idx)} className="hover:bg-gray-50/50 transition-colors">
                {columns.map((col) => (
                  <td key={col.key} className="py-3 px-4">
                    {col.render ? col.render(row[col.key], row, idx) : (row[col.key] ?? '-')}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
