import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  PlusCircle,
} from 'lucide-react';
import { CATEGORIES } from '@/shared/types/domain';
import { cn } from '@/shared/utils/cn';
import { formatCurrency } from '@/shared/utils/formatCurrency';
import type { ReceiptAuditResult } from '../services/receiptAuditService';

interface AuditDivergenceListsProps {
  result: ReceiptAuditResult;
}

export function AuditDivergenceLists({ result }: AuditDivergenceListsProps) {
  const isPerfectMatch =
    result.priceDifferences.length === 0 &&
    result.oneToManyMatches.length === 0 &&
    result.missingFromList.length === 0 &&
    result.missingFromReceipt.length === 0;

  if (isPerfectMatch) {
    return (
      <div className="rounded-2xl bg-[#10b981]/15 border border-[#10b981]/40 p-4 text-center">
        <CheckCircle2 className="h-7 w-7 text-[#10b981] mx-auto mb-1.5" />
        <p className="text-sm font-bold text-[#f5f5f5]">
          Tudo conferido sem divergências!
        </p>
        <p className="text-xs text-[#b0b0b0] mt-0.5">
          Os itens e preços batem exatamente com a nota fiscal.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {result.priceDifferences.length > 0 ? (
        <section className="space-y-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#fbbf24] flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 text-[#f59e0b]" />
            Divergência de Preço ({result.priceDifferences.length})
          </h3>
          <div className="rounded-2xl bg-[#f59e0b]/10 border border-[#f59e0b]/40 divide-y divide-[#f59e0b]/25 overflow-hidden">
            {result.priceDifferences.map((diff) => (
              <div
                key={diff.itemId}
                className="p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#f5f5f5] truncate">
                    {diff.listName}
                  </p>
                  <p className="text-xs text-[#b0b0b0] mt-0.5 flex items-center gap-1 flex-wrap">
                    <span>App: {formatCurrency(diff.listPrice)}</span>
                    <ArrowRight className="h-3 w-3 text-[#f59e0b]" />
                    <span className="text-[#f5f5f5] font-semibold">
                      Nota: {formatCurrency(diff.receiptPrice)}
                    </span>
                  </p>
                </div>
                <span
                  className={cn(
                    'text-xs font-extrabold shrink-0 px-2 py-1 rounded-lg',
                    diff.difference > 0
                      ? 'bg-[#ef4444]/15 text-[#f87171]'
                      : 'bg-[#10b981]/15 text-[#34d399]',
                  )}
                >
                  {diff.difference > 0 ? '+' : ''}
                  {formatCurrency(diff.difference)}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {result.missingFromList.length > 0 ? (
        <section className="space-y-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
            <PlusCircle className="h-4 w-4 text-sky-400" />
            Na Nota, mas fora da Lista ({result.missingFromList.length})
          </h3>
          <div className="rounded-2xl bg-sky-500/10 border border-sky-400/35 divide-y divide-sky-400/20 overflow-hidden">
            {result.missingFromList.map((extra, idx) => {
              const cat = CATEGORIES[extra.category];
              return (
                <div
                  key={`${extra.receiptName}-${idx}`}
                  className="p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#f5f5f5] truncate">
                      {cat.emoji} {extra.receiptName}
                    </p>
                    <p className="text-xs text-[#b0b0b0] mt-0.5">
                      {String(extra.quantity).replace('.', ',')} {extra.unit} •{' '}
                      {cat.label}
                    </p>
                  </div>
                  <span className="text-xs font-extrabold text-[#34d399] shrink-0">
                    {formatCurrency(extra.receiptPrice)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {result.oneToManyMatches.length > 0 ? (
        <section className="space-y-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#34d399] flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-[#10b981]" />
            Itens desmembrados na Nota ({result.oneToManyMatches.length})
          </h3>
          <div className="rounded-2xl bg-[#10b981]/10 border border-[#10b981]/35 divide-y divide-[#10b981]/20 overflow-hidden">
            {result.oneToManyMatches.map((group) => (
              <div key={group.listItemId} className="p-3.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#f5f5f5] truncate">
                    {group.listName} → {group.receiptItems.length} itens reais
                  </p>
                  <span className="text-xs font-extrabold text-[#34d399] shrink-0">
                    {formatCurrency(group.combinedReceiptPrice)}
                  </span>
                </div>
                <p className="text-[11px] text-[#b0b0b0] leading-snug">
                  {group.receiptItems
                    .map(
                      (ri) =>
                        `${ri.receiptName} (${formatCurrency(ri.receiptTotalPrice)})`,
                    )
                    .join(' • ')}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {result.missingFromReceipt.length > 0 ? (
        <section className="space-y-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#f87171] flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 text-[#ef4444]" />
            Na Lista, mas fora da Nota ({result.missingFromReceipt.length})
          </h3>
          <p className="text-[11px] text-[#fca5a5] leading-snug">
            Ao aplicar, estes itens serão removidos desta compra e devolvidos para a
            Lista de Compras.
          </p>
          <div className="rounded-2xl bg-[#ef4444]/10 border border-[#ef4444]/40 divide-y divide-[#ef4444]/25 overflow-hidden">
            {result.missingFromReceipt.map((missing) => (
              <div
                key={missing.itemId}
                className="p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#f5f5f5] truncate">
                    {missing.listName}
                  </p>
                  <p className="text-[11px] text-[#b0b0b0] mt-0.5">
                    {String(missing.quantity).replace('.', ',')} {missing.unit}
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#b0b0b0] shrink-0">
                  {missing.listPrice > 0
                    ? formatCurrency(missing.listPrice)
                    : 'Sem preço'}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
