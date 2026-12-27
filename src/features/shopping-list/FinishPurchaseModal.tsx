import { useState } from 'react';
import { CheckCircle2, Receipt, Sparkles } from 'lucide-react';
import { Modal } from '@/shared/components/Modal';
import { Button } from '@/shared/components/Button';
import type { ShoppingItem } from '@/shared/types/domain';
import { formatCurrency } from '@/shared/utils/formatCurrency';

interface FinishPurchaseModalProps {
  open: boolean;
  onClose: () => void;
  checkedItems: ShoppingItem[];
  pendingCount: number;
  onOpenReceiptAudit: () => void;
  onConfirm: () => Promise<void>;
}

export function FinishPurchaseModal({
  open,
  onClose,
  checkedItems,
  pendingCount,
  onOpenReceiptAudit,
  onConfirm,
}: FinishPurchaseModalProps) {
  const [submitting, setSubmitting] = useState(false);

  const totalSpent = checkedItems.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0,
  );

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Finalizar Compra"
      description="Confirme os itens do carrinho para registrar no histórico e atualizar previsões."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={() => void handleConfirm()} isLoading={submitting}>
            <CheckCircle2 className="h-4 w-4" />
            Finalizar Compra
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-2xl bg-[#3c3c3c] border border-[#10b981]/40 p-4 flex items-center gap-3.5">
          <div className="h-12 w-12 rounded-xl bg-[#10b981] text-[#111815] flex items-center justify-center shrink-0">
            <Receipt className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#b0b0b0]">
              {checkedItems.length}{' '}
              {checkedItems.length === 1 ? 'item no carrinho' : 'itens no carrinho'}
            </p>
            <p className="text-xl font-extrabold text-[#10b981]">
              {formatCurrency(totalSpent)}
            </p>
          </div>
        </div>

        <ul className="space-y-2 text-xs text-[#b0b0b0]">
          <li className="flex items-start gap-2">
            <Sparkles className="h-4 w-4 text-[#10b981] shrink-0 mt-0.5" />
            <span>
              Salva os itens comprados em <strong className="text-[#f5f5f5]">purchaseHistory</strong> e
              dispara o motor de previsão de consumo (IA / local).
            </span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#10b981] shrink-0 mt-0.5" />
            <span>
              {pendingCount > 0
                ? `Os ${pendingCount} itens não encontrados continuarão na lista ativa.`
                : 'A lista ativa ficará limpa para a próxima ida ao mercado.'}
            </span>
          </li>
        </ul>

        <Button
          variant="secondary"
          fullWidth
          onClick={() => {
            onClose();
            onOpenReceiptAudit();
          }}
          className="border-[#10b981]/40 text-[#f5f5f5]"
        >
          <Receipt className="h-4 w-4 text-[#10b981]" />
          Conferir com Nota Fiscal
        </Button>
      </div>
    </Modal>
  );
}
