import { describe, expect, it } from 'vitest';
import {
  reconcileReceiptDeterministically,
  type AuditTargetItem,
  type GeminiRawReceipt,
} from './receiptAuditService';

describe('reconcileReceiptDeterministically', () => {
  it('faz Match por Preço Exato (Bife vs Coxão mole R$ 31,67 e Requeijão vs REQ CREM TIROLEZ R$ 11,98)', () => {
    const listItems: AuditTargetItem[] = [
      {
        id: 'item-bife',
        name: 'Bife',
        category: 'acougue',
        quantity: 1,
        unit: 'kg',
        price: 31.67,
      },
      {
        id: 'item-req',
        name: 'Requeijão',
        category: 'laticinios',
        quantity: 1,
        unit: 'un',
        price: 11.98,
      },
    ];

    const rawReceipt: GeminiRawReceipt = {
      receiptTotal: 43.65,
      receiptDiscounts: 0,
      receiptItems: [
        {
          receiptName: 'COXAO MOLE BOVINO',
          quantity: 0.85,
          unit: 'kg',
          category: 'acougue',
          receiptTotalPrice: 31.67,
          suggestedItemId: null, // Mesmo sem sugestão da IA, o preço exato casa!
        },
        {
          receiptName: 'REQ CREM TIROLEZ 200G TRAD',
          quantity: 1,
          unit: 'un',
          category: 'laticinios',
          receiptTotalPrice: 11.98,
          suggestedItemId: null,
        },
      ],
    };

    const result = reconcileReceiptDeterministically(rawReceipt, listItems, []);

    expect(result.matchedItems).toHaveLength(2);
    expect(result.matchedOkCount).toBe(2);
    expect(result.priceDifferences).toHaveLength(0);
    expect(result.missingFromList).toHaveLength(0);
    expect(result.missingFromReceipt).toHaveLength(0);
  });

  it('faz Match 1-para-N por Soma de Variações (Sabonete R$ 19,95 -> 3 Sabonete Palmolive somando R$ 19,95)', () => {
    const listItems: AuditTargetItem[] = [
      {
        id: 'item-sabonete',
        name: 'Sabonete',
        category: 'higiene',
        quantity: 5,
        unit: 'un',
        price: 19.95,
      },
    ];

    const rawReceipt: GeminiRawReceipt = {
      receiptTotal: 19.95,
      receiptDiscounts: 0,
      receiptItems: [
        {
          receiptName: 'Sabonete Palmolive Erva Doce',
          quantity: 1,
          unit: 'un',
          category: 'higiene',
          receiptTotalPrice: 3.99,
          suggestedItemId: null,
        },
        {
          receiptName: 'Sabonete Palmolive Mel',
          quantity: 2,
          unit: 'un',
          category: 'higiene',
          receiptTotalPrice: 7.98,
          suggestedItemId: null,
        },
        {
          receiptName: 'Sabonete Palmolive Lavanda',
          quantity: 2,
          unit: 'un',
          category: 'higiene',
          receiptTotalPrice: 7.98,
          suggestedItemId: null,
        },
      ],
    };

    const result = reconcileReceiptDeterministically(rawReceipt, listItems, []);

    expect(result.oneToManyMatches).toHaveLength(1);
    expect(result.oneToManyMatches[0]?.listItemId).toBe('item-sabonete');
    expect(result.oneToManyMatches[0]?.receiptItems).toHaveLength(3);
    expect(result.oneToManyMatches[0]?.combinedReceiptPrice).toBe(19.95);
    expect(result.missingFromList).toHaveLength(0);
    expect(result.missingFromReceipt).toHaveLength(0);
    expect(result.priceDifferences).toHaveLength(0);
    expect(result.matchedOkCount).toBe(1);
  });

  it('é idempotente: conferir a mesma nota sobre uma compra já corrigida retorna zero duplicatas e zero divergências', () => {
    const alreadySyncedItems: AuditTargetItem[] = [
      {
        id: 'ph-1',
        name: 'Coxão Mole Bovino',
        category: 'acougue',
        quantity: 0.85,
        unit: 'kg',
        price: 31.67,
      },
      {
        id: 'ph-2',
        name: 'Sabonete Palmolive Erva Doce',
        category: 'higiene',
        quantity: 1,
        unit: 'un',
        price: 3.99,
      },
      {
        id: 'ph-3',
        name: 'Sabonete Palmolive Mel',
        category: 'higiene',
        quantity: 2,
        unit: 'un',
        price: 7.98,
      },
    ];

    const sameReceipt: GeminiRawReceipt = {
      receiptTotal: 43.64,
      receiptDiscounts: 0,
      receiptItems: [
        {
          receiptName: 'Coxão Mole Bovino',
          quantity: 0.85,
          unit: 'kg',
          category: 'acougue',
          receiptTotalPrice: 31.67,
          suggestedItemId: 'ph-1',
        },
        {
          receiptName: 'Sabonete Palmolive Erva Doce',
          quantity: 1,
          unit: 'un',
          category: 'higiene',
          receiptTotalPrice: 3.99,
          suggestedItemId: 'ph-2',
        },
        {
          receiptName: 'Sabonete Palmolive Mel',
          quantity: 2,
          unit: 'un',
          category: 'higiene',
          receiptTotalPrice: 7.98,
          suggestedItemId: 'ph-3',
        },
      ],
    };

    const result = reconcileReceiptDeterministically(
      sameReceipt,
      alreadySyncedItems,
      [],
    );

    expect(result.matchedItems).toHaveLength(3);
    expect(result.matchedOkCount).toBe(3);
    expect(result.oneToManyMatches).toHaveLength(0);
    expect(result.priceDifferences).toHaveLength(0);
    expect(result.missingFromList).toHaveLength(0);
    expect(result.missingFromReceipt).toHaveLength(0);
  });

  it('aplica Prioridade da NF: itens apenas na lista vão para missingFromReceipt e divergências > R$ 0,05 são calculadas', () => {
    const listItems: AuditTargetItem[] = [
      {
        id: 'item-cafe',
        name: 'Café Torrado',
        category: 'bebidas',
        quantity: 1,
        unit: 'pct',
        price: 20.0,
      },
      {
        id: 'item-nao-passou',
        name: 'Azeite Extra Virgem',
        category: 'mercearia',
        quantity: 1,
        unit: 'un',
        price: 42.9,
      },
    ];

    const rawReceipt: GeminiRawReceipt = {
      receiptTotal: 29.9,
      receiptDiscounts: 2.0,
      receiptItems: [
        {
          receiptName: 'CAFE MELITTA 500G',
          quantity: 1,
          unit: 'pct',
          category: 'bebidas',
          receiptTotalPrice: 24.5,
          suggestedItemId: 'item-cafe',
        },
        {
          receiptName: 'CHOCOLATE LACTA',
          quantity: 1,
          unit: 'un',
          category: 'mercearia',
          receiptTotalPrice: 7.4,
          suggestedItemId: null,
        },
      ],
    };

    const result = reconcileReceiptDeterministically(rawReceipt, listItems, []);

    expect(result.priceDifferences).toHaveLength(1);
    expect(result.priceDifferences[0]?.itemId).toBe('item-cafe');
    expect(result.priceDifferences[0]?.difference).toBe(4.5);

    expect(result.missingFromList).toHaveLength(1);
    expect(result.missingFromList[0]?.receiptName).toBe('CHOCOLATE LACTA');

    expect(result.missingFromReceipt).toHaveLength(1);
    expect(result.missingFromReceipt[0]?.itemId).toBe('item-nao-passou');
    expect(result.missingFromReceipt[0]?.listName).toBe('Azeite Extra Virgem');
    expect(result.receiptDiscounts).toBe(2.0);
  });
});
