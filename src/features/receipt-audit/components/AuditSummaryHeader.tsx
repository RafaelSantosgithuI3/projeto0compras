import { CheckCircle2 } from 'lucide-react';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { cn } from '@/shared/utils/cn';
import { formatCurrency } from '@/shared/utils/formatCurrency';

interface AuditSummaryHeaderProps {
  appTotal: number;
  receiptTotal: number | null;
  receiptDiscounts: number;
  matchedOkCount: number;
}

export function AuditSummaryHeader({
  appTotal,
  receiptTotal,
  receiptDiscounts,
  matchedOkCount,
}: AuditSummaryHeaderProps) {
  const totalDiff =
    receiptTotal !== null
      ? Number((receiptTotal - appTotal).toFixed(2))
      : null;

  return (
    <div className="rounded-2xl bg-[#3c3c3c] border border-[#4a4a4a] p-4 space-y-2.5">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <p className="text-[11px] font-semibold text-[#b0b0b0] uppercase">
            Total no App
          </p>
          <p className="text-lg font-extrabold text-[#f5f5f5]">
            {formatCurrency(appTotal)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] font-semibold text-[#b0b0b0] uppercase">
            Total na Nota
          </p>
          <p className="text-lg font-extrabold text-[#10b981]">
            {receiptTotal !== null ? formatCurrency(receiptTotal) : 'Não lido'}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-[#4a4a4a] text-xs flex-wrap gap-2">
        <StatusBadge
          variant="emerald"
          icon={<CheckCircle2 className="h-3.5 w-3.5" />}
        >
          {matchedOkCount}{' '}
          {matchedOkCount === 1 ? 'item conferido' : 'itens conferidos'}
        </StatusBadge>

        {totalDiff !== null ? (
          <span
            className={cn(
              'font-extrabold',
              Math.abs(totalDiff) <= 0.05
                ? 'text-[#10b981]'
                : totalDiff > 0
                  ? 'text-[#ef4444]'
                  : 'text-[#10b981]',
            )}
          >
            Diferença: {totalDiff > 0 ? '+' : ''}
            {formatCurrency(totalDiff)}
          </span>
        ) : null}
      </div>

      {receiptDiscounts > 0 ? (
        <div className="flex items-center justify-between text-xs pt-1 text-[#34d399]">
          <span>Descontos na nota</span>
          <span className="font-bold">-{formatCurrency(receiptDiscounts)}</span>
        </div>
      ) : null}
    </div>
  );
}
