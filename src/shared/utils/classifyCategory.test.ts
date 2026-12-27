import { describe, expect, it } from 'vitest';
import type { FavoriteItem } from '@/shared/types/domain';
import {
  classifyItemCategory,
  getDefaultUnitForCategory,
} from './classifyCategory';

describe('classifyItemCategory', () => {
  it('classifica cortes de carne e derivados em Açougue ignorando acentos e maiúsculas', () => {
    expect(classifyItemCategory('Picadinho')).toBe('acougue');
    expect(classifyItemCategory('PATINHO MOÍDO')).toBe('acougue');
    expect(classifyItemCategory('Linguiça de frango')).toBe('acougue');
    expect(classifyItemCategory('Contrafilé bovino')).toBe('acougue');
    expect(classifyItemCategory('Peito de Frango')).toBe('acougue');
  });

  it('classifica frutas e verduras em Hortifrúti ignorando acentos e plurais', () => {
    expect(classifyItemCategory('Melão')).toBe('hortifruti');
    expect(classifyItemCategory('Limão')).toBe('hortifruti');
    expect(classifyItemCategory('Limões')).toBe('hortifruti');
    expect(classifyItemCategory('Bananas Prata')).toBe('hortifruti');
    expect(classifyItemCategory('Cheiro verde')).toBe('hortifruti');
  });

  it('classifica itens de higiene pessoal em Higiene (incluindo termos compostos e plurais)', () => {
    expect(classifyItemCategory('Cotonete')).toBe('higiene');
    expect(classifyItemCategory('Cotonetes')).toBe('higiene');
    expect(classifyItemCategory('Hastes flexíveis')).toBe('higiene');
    expect(classifyItemCategory('Desodorante Rexona')).toBe('higiene');
    expect(classifyItemCategory('Papel Higiênico')).toBe('higiene');
  });

  it('prioriza termos compostos corretamente (ex: Água Sanitária -> Limpeza, Peito de Peru -> Laticínios)', () => {
    expect(classifyItemCategory('Água Sanitária Qboa')).toBe('limpeza');
    expect(classifyItemCategory('Peito de Peru Fatiado')).toBe('laticinios');
    expect(classifyItemCategory('Molho de Tomate')).toBe('mercearia');
  });

  it('prioriza a categoria aprendida em favorites antes do dicionário', () => {
    const favorites: FavoriteItem[] = [
      {
        id: 'fav-custom',
        name: 'Pão de Queijo Congelado',
        normalizedName: 'pao de queijo congelado',
        category: 'laticinios',
        defaultQuantity: 1,
        unit: 'pct',
        lastPrice: 18.9,
        updatedAt: '2026-12-27T00:00:00.000Z',
      },
    ];

    expect(classifyItemCategory('Pão de Queijo Congelado', favorites)).toBe(
      'laticinios',
    );
    expect(classifyItemCategory('pao de queijo congelado', favorites)).toBe(
      'laticinios',
    );
  });

  it('retorna "outros" como fallback quando não há correspondência', () => {
    expect(classifyItemCategory('Carregador USB-C')).toBe('outros');
    expect(classifyItemCategory('')).toBe('outros');
  });

  it('define "kg" como unidade padrão para Açougue e "un" para demais categorias', () => {
    expect(getDefaultUnitForCategory('acougue')).toBe('kg');
    expect(getDefaultUnitForCategory('hortifruti')).toBe('un');
    expect(getDefaultUnitForCategory('higiene')).toBe('un');
    expect(getDefaultUnitForCategory('mercearia')).toBe('un');
  });
});
