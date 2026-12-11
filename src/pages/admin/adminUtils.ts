import type { AdminPermissionMatrix, PermissionAction, PermissionModule } from '../../types';

export function canPerm(
  permissions: AdminPermissionMatrix | null | undefined,
  mod: PermissionModule,
  action: PermissionAction,
): boolean {
  if (!permissions) return false;
  return Boolean(permissions[mod]?.includes(action));
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Failed to read file "${file.name}"`));
    reader.readAsDataURL(file);
  });
}

function escapeCsvCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  return `"${s.replace(/"/g, '""')}"`;
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][],
): void {
  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const CARD_CLS =
  'bg-white rounded-2xl border border-[#EAE7E1] shadow-[0_2px_10px_rgba(17,17,17,0.03)]';

export const SUBCARD_CLS =
  'bg-[#F8F5EF] rounded-xl border border-[#EAE7E1]';

export const INPUT_CLS =
  'w-full rounded-lg bg-white border border-[#EAE7E1] px-3 py-2 text-sm text-[#111111] placeholder:text-[#111111]/40 focus:outline-none focus:border-[#C69A43]';

export const TH_CLS =
  'bg-[#F8F5EF] border-b border-[#EAE7E1] text-[11px] font-semibold text-[#111111]/65 uppercase tracking-wider';
