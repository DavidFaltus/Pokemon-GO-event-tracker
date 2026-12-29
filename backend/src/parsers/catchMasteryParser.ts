import * as cheerio from 'cheerio';
import { ClassifiedSection } from './semanticClassifier';
import { SpecialEventCatchMastery } from '../types';
import { splitMultiPokemonNames } from '../ingest/multiPokemonUtils';

export function parseCatchMasteryFromSections(
  sections: ClassifiedSection[],
  $: cheerio.CheerioAPI,
  eventName: string = ''
): SpecialEventCatchMastery | undefined {
  const isMastery = eventName.toLowerCase().includes('catch mastery') ||
    sections.some(s => s.type === 'THROW_BONUSES' || s.headingText.toLowerCase().includes('throw') || s.headingText.toLowerCase().includes('catch mastery'));

  if (!isMastery) return undefined;

  let featuredPokemonList: string[] = [];
  // Extract single or multi-Pokémon names before or after "Catch Mastery"
  // e.g. "Phantump Catch Mastery", "Archen & Omanyte Catch Mastery", "Catch Mastery: Archen, Omanyte, and Kabuto"
  const beforeMatch = eventName.match(/^(.+?)\s+Catch\s+Mastery\b/i);
  const afterColonMatch = eventName.match(/Catch\s+Mastery\s*[:\-–—]\s*(.+)$/i);
  const candidate = (beforeMatch?.[1] || afterColonMatch?.[1] || '').trim();
  if (candidate && !/^(?:ice|ghost|fighting|dragon|water|fire|grass|electric|psychic|dark|fairy|steel|rock|ground|flying|poison|bug|normal)$/i.test(candidate)) {
    featuredPokemonList = splitMultiPokemonNames(candidate);
  }
  const featuredPokemon = featuredPokemonList.join(' & ');

  const throwBonuses: SpecialEventCatchMastery['throwBonuses'] = [
    { throwType: 'nice', xpMultiplier: '2×', candyBonus: '+1 Candy' },
    { throwType: 'great', xpMultiplier: '2×', candyBonus: '+2 Candy' },
    { throwType: 'excellent', xpMultiplier: '2×', candyBonus: '+3 Candy' }
  ];

  return {
    featuredPokemon: featuredPokemon || undefined,
    ...(featuredPokemonList.length > 0 ? { featuredPokemonList } : {}),
    shinyRateBoosted: true,
    estimatedShinyRate: '~1/128',
    throwBonuses,
    timedResearchStagesCount: 10,
    totalEncountersFromResearch: 40
  };
}
