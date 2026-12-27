import type { CategoryId, FavoriteItem, UnitType } from '@/shared/types/domain';
import { normalizeText } from './normalizeText';

interface KeywordRule {
  phrase: string;
  tokens: string[];
  category: CategoryId;
}

const RAW_KEYWORDS: Record<Exclude<CategoryId, 'outros'>, string[]> = {
  acougue: [
    'carne',
    'picadinho',
    'acem',
    'patinho',
    'alcatra',
    'picanha',
    'contrafile',
    'costela',
    'maminha',
    'fraldinha',
    'musculo',
    'bife',
    'moida',
    'carne moida',
    'frango',
    'peito de frango',
    'coxa',
    'sobrecoxa',
    'asa',
    'file',
    'sassami',
    'linguica',
    'calabresa',
    'salsicha',
    'bacon',
    'bisteca',
    'lombo',
    'pernil',
    'porco',
    'peixe',
    'tambaqui',
    'pirarucu',
    'jaraqui',
    'tilapia',
    'salmao',
    'camarao',
    'figado',
    'charque',
    'jaba',
  ],
  hortifruti: [
    'fruta',
    'banana',
    'maca',
    'pera',
    'uva',
    'laranja',
    'limao',
    'tangerina',
    'mexerica',
    'mamao',
    'melao',
    'melancia',
    'abacaxi',
    'manga',
    'morango',
    'abacate',
    'goiaba',
    'maracuja',
    'kiwi',
    'coco',
    'tomate',
    'cebola',
    'alho',
    'batata',
    'cenoura',
    'beterraba',
    'abobora',
    'jerimum',
    'chuchu',
    'pepino',
    'pimentao',
    'alface',
    'couve',
    'cheiro verde',
    'coentro',
    'cebolinha',
    'rucula',
    'brocolis',
    'repolho',
    'macaxeira',
    'mandioca',
    'inhame',
    'gengibre',
    'verdura',
    'legume',
  ],
  higiene: [
    'cotonete',
    'haste flexivel',
    'hastes flexiveis',
    'sabonete',
    'shampoo',
    'xampu',
    'condicionador',
    'creme dental',
    'pasta de dente',
    'escova de dente',
    'fio dental',
    'enxaguante bucal',
    'desodorante',
    'papel higienico',
    'absorvente',
    'fralda',
    'lenco umedecido',
    'algodao',
    'acetona',
    'barbeador',
    'lamina',
    'gilete',
    'hidratante',
    'protetor solar',
    'perfume',
  ],
  limpeza: [
    'detergente',
    'sabao em po',
    'sabao liquido',
    'amaciante',
    'agua sanitaria',
    'qboa',
    'desinfetante',
    'alvejante',
    'esponja',
    'bombril',
    'palha de aco',
    'pano de chao',
    'saco de lixo',
    'limpa vidro',
    'multiuso',
    'veja',
    'cera',
    'inseticida',
    'alcool',
  ],
  laticinios: [
    'leite',
    'queijo',
    'mussarela',
    'prato',
    'requeijao',
    'manteiga',
    'margarina',
    'iogurte',
    'creme de leite',
    'leite condensado',
    'nata',
    'danone',
    'yakult',
    'presunto',
    'peito de peru',
    'ovos',
    'ovo',
  ],
  bebidas: [
    'agua',
    'refrigerante',
    'coca',
    'guarana',
    'suco',
    'cerveja',
    'vinho',
    'energetico',
    'cafe',
    'achocolatado',
    'toddy',
    'nescau',
    'cha',
  ],
  mercearia: [
    'arroz',
    'feijao',
    'macarrao',
    'oleo',
    'azeite',
    'acucar',
    'sal',
    'farinha',
    'trigo',
    'tapioca',
    'cuscuz',
    'flocao',
    'molho de tomate',
    'extrato',
    'milho',
    'ervilha',
    'atum',
    'sardinha',
    'biscoito',
    'bolacha',
    'pao',
    'torrada',
    'tempero',
    'sazon',
    'vinagre',
    'maionese',
    'ketchup',
    'mostarda',
  ],
};

/**
 * Remove plurais simples em português para comparação de tokens.
 */
function singularizeToken(token: string): string {
  if (token.length <= 3) return token;
  if (token.endsWith('oes') || token.endsWith('aes')) {
    return `${token.slice(0, -3)}ao`;
  }
  if (token.endsWith('eis') && token.length > 4) {
    return `${token.slice(0, -3)}el`;
  }
  if (token.endsWith('es') && /(r|z|s)es$/.test(token)) {
    return token.slice(0, -2);
  }
  if (token.endsWith('s') && !token.endsWith('ss')) {
    return token.slice(0, -1);
  }
  return token;
}

function tokenizeNormalized(text: string): string[] {
  const norm = normalizeText(text);
  if (!norm) return [];
  return norm.split(' ').map(singularizeToken);
}

// Regras pré-compiladas ordenadas por especificidade (frases compostas primeiro, depois palavras maiores)
const COMPILED_RULES: KeywordRule[] = (
  Object.entries(RAW_KEYWORDS) as [Exclude<CategoryId, 'outros'>, string[]][]
)
  .flatMap(([category, words]) =>
    words.map((word) => {
      const phrase = normalizeText(word);
      return {
        phrase,
        tokens: tokenizeNormalized(phrase),
        category,
      };
    }),
  )
  .sort((a, b) => {
    if (b.tokens.length !== a.tokens.length) {
      return b.tokens.length - a.tokens.length;
    }
    return b.phrase.length - a.phrase.length;
  });

function matchesTokenSequence(inputTokens: string[], ruleTokens: string[]): boolean {
  if (ruleTokens.length === 0 || inputTokens.length < ruleTokens.length) {
    return false;
  }
  for (let i = 0; i <= inputTokens.length - ruleTokens.length; i++) {
    let allMatch = true;
    for (let j = 0; j < ruleTokens.length; j++) {
      if (inputTokens[i + j] !== ruleTokens[j]) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) return true;
  }
  return false;
}

/**
 * Classifica automaticamente a categoria do item:
 * 1. Prioridade máxima: se o item já existe em `favorites`, usa a categoria salva lá.
 * 2. Dicionário offline normalizado (frases compostas têm prioridade sobre palavras simples).
 * 3. Fallback: 'outros'.
 */
export function classifyItemCategory(
  rawName: string,
  favorites: readonly FavoriteItem[] = [],
): CategoryId {
  const normalized = normalizeText(rawName);
  if (!normalized) return 'outros';

  const singularJoined = tokenizeNormalized(normalized).join(' ');

  // 1. Prioridade de aprendizado (Itens Frequentes)
  const favMatch = favorites.find((fav) => {
    if (fav.normalizedName === normalized) return true;
    return tokenizeNormalized(fav.normalizedName).join(' ') === singularJoined;
  });
  if (favMatch) {
    return favMatch.category;
  }

  // 2. Correspondência no dicionário offline (frases compostas primeiro)
  const inputTokens = tokenizeNormalized(normalized);
  for (const rule of COMPILED_RULES) {
    if (matchesTokenSequence(inputTokens, rule.tokens)) {
      return rule.category;
    }
  }

  // 3. Fallback
  return 'outros';
}

export function getDefaultUnitForCategory(category: CategoryId): UnitType {
  return category === 'acougue' ? 'kg' : 'un';
}
