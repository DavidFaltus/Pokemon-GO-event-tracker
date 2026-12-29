import type { Language } from '../data/translations';

const STATUS_PREFIX_RE =
  /^(gigantamax|g-max|dynamax|super\s+mega|primal|shadow|mega)\s+/i;

const COSTUME_CLAUSE_RE =
  /\b(?:wearing|with\s+(?:a|an)\s+|costumed?|holiday|festive|scarf|hat|cap|crown|ribbon|bow|shirt|attire|outfit|visor|flower|glasses|tie|cape|sunglasses)\b/i;

const PLACEHOLDER_RE = /^(?:unannounced|\?+|tba|tbd|mystery|unknown)$/i;

function splitTopLevelDelimiters(input: string): string[] {
  const segments: string[] = [];
  let current = '';
  let depth = 0;

  const pushCurrent = () => {
    const cleaned = current.replace(/^[*✨\s]+|[*✨\s]+$/g, '').trim();
    if (cleaned) segments.push(cleaned);
    current = '';
  };

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '(' || ch === '（') {
      depth++;
      current += ch;
      continue;
    }
    if (ch === ')' || ch === '）') {
      depth = Math.max(0, depth - 1);
      current += ch;
      continue;
    }

    if (depth === 0) {
      if (ch === ',' || ch === ';' || ch === '・' || ch === '/' || ch === '&' || ch === '+') {
        if (ch === '&' && COSTUME_CLAUSE_RE.test(current)) {
          const rest = input.slice(i + 1);
          if (COSTUME_CLAUSE_RE.test(rest) && !/[,;・/]/.test(rest)) {
            current += ch;
            continue;
          }
        }
        pushCurrent();
        continue;
      }

      if (/\s/.test(ch)) {
        const rest = input.slice(i);
        const conjMatch = rest.match(/^\s+(and|a|и)\s+/i);
        if (conjMatch) {
          const conjWord = conjMatch[1].toLowerCase();
          const afterConj = rest.slice(conjMatch[0].length);
          const beforeTrimmed = current.trim();

          const isEnglishArticleA =
            conjWord === 'a' &&
            /\b(?:wearing|with|in|holding|carrying|as|for|of|the)\s*$/i.test(beforeTrimmed);

          const isCostumeConjunction =
            (conjWord === 'and' || conjWord === 'a') &&
            /\b(?:wearing|with\s+(?:a|an))\b/i.test(beforeTrimmed) &&
            !/\b(?:wearing|with\s+(?:a|an))\b/i.test(afterConj) &&
            COSTUME_CLAUSE_RE.test(afterConj);

          if (!isEnglishArticleA && !isCostumeConjunction) {
            pushCurrent();
            i += conjMatch[0].length - 1;
            continue;
          }
        }
      }
    }

    current += ch;
  }

  pushCurrent();
  return segments;
}

/**
 * Canonical deterministic splitter for single or multi-Pokémon strings (frontend mirror).
 *
 * Examples:
 * - "Plusle and Minun" -> ["Plusle", "Minun"]
 * - "Plusle & Minun" -> ["Plusle", "Minun"]
 * - "Goldeen, Remoraid, Finneon" -> ["Goldeen", "Remoraid", "Finneon"]
 * - "Dynamax Passimian and Oranguru" -> ["Dynamax Passimian", "Dynamax Oranguru"]
 * - "Mega Charizard X & Y" -> ["Mega Charizard X", "Mega Charizard Y"]
 * - "Pikachu wearing a red and blue scarf" -> ["Pikachu wearing a red and blue scarf"]
 */
export function splitMultiPokemonNames(raw: string | null | undefined): string[] {
  if (!raw || typeof raw !== 'string') return [];
  const trimmed = raw
    .replace(/^[*✨\s]+|[*✨\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!trimmed || PLACEHOLDER_RE.test(trimmed)) return [];

  const xyMatch = trimmed.match(
    /^((?:Mega|Shadow|Dynamax|Gigantamax|Primal)\s+[A-Za-z0-9'’.-]+)\s+([XY])\s*(?:and|&|\/|\+|a|и)\s*([XY])$/i
  );
  if (xyMatch) {
    const base = xyMatch[1].trim();
    return [`${base} ${xyMatch[2].toUpperCase()}`, `${base} ${xyMatch[3].toUpperCase()}`];
  }

  const rawParts = splitTopLevelDelimiters(trimmed)
    .map((p) => p.replace(/^[*✨,\s-]+|[*✨,\s-]+$/g, '').trim())
    .filter((p) => p.length > 0 && !PLACEHOLDER_RE.test(p));

  if (rawParts.length <= 1) {
    return rawParts;
  }

  const firstPrefixMatch = rawParts[0].match(STATUS_PREFIX_RE);
  const sharedStatusPrefix = firstPrefixMatch ? firstPrefixMatch[0] : '';

  const expanded: string[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < rawParts.length; i++) {
    let part = rawParts[i];
    if (i > 0 && sharedStatusPrefix && !STATUS_PREFIX_RE.test(part)) {
      part = `${sharedStatusPrefix}${part}`.replace(/\s+/g, ' ').trim();
    }
    const key = part.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      expanded.push(part);
    }
  }

  return expanded;
}

/**
 * Joins an array of localized Pokémon names using natural conjunctions for each language.
 */
export function joinLocalizedPokemonNames(names: string[], lang: Language): string {
  const clean = names.map((n) => (n || '').trim()).filter(Boolean);
  if (clean.length === 0) return '';
  if (clean.length === 1) return clean[0];

  if (lang === 'ja') {
    return clean.join('・');
  }

  const conj = lang === 'cs' ? ' a ' : lang === 'ru' ? ' и ' : ' & ';
  if (clean.length === 2) {
    return `${clean[0]}${conj}${clean[1]}`;
  }
  return `${clean.slice(0, -1).join(', ')}${conj}${clean[clean.length - 1]}`;
}

/**
 * Word-boundary safe matcher for detecting a Pokémon name inside a larger title string
 * without substring false positives (e.g. "Mew" inside "Mewtwo", "Aron" inside "Marathon").
 */
export function matchesPokemonWordBoundary(haystack: string, pokemonName: string): boolean {
  if (!haystack || !pokemonName) return false;
  const escaped = pokemonName.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!escaped) return false;
  const re = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
  return re.test(haystack);
}
