import { describe, it, expect } from 'vitest';
import {
  classifyPokemonTraits,
  findVariantRankingRow,
  isHighTierBossTier,
  isLowTierBossTier,
} from './pokemonTraitsHelper';
import {
  EXTRA_STARDUST_MAP,
  REGIONAL_POKEMON_DB,
  getExtraStardustInfo,
  getRegionalTraitInfo,
} from '../data/pokemonSpecialTraits';

describe('pokemonSpecialTraits & pokemonTraitsHelper', () => {
  it('exposes complete shared EXTRA_STARDUST_MAP and REGIONAL_POKEMON_DB datasets', () => {
    expect(Object.keys(EXTRA_STARDUST_MAP).length).toBeGreaterThanOrEqual(23);
    expect(EXTRA_STARDUST_MAP['audino'].base).toBe(2100);
    expect(EXTRA_STARDUST_MAP['cloyster'].base).toBe(1200);
    expect(EXTRA_STARDUST_MAP['shellder'].base).toBe(1000);
    expect(EXTRA_STARDUST_MAP['chimecho'].base).toBe(1000);
    expect(EXTRA_STARDUST_MAP['delibird'].base).toBe(500);
    expect(getExtraStardustInfo('Delibird wearing holiday ribbon')?.base).toBe(500);
    expect(getExtraStardustInfo('Alolan Meowth')?.base).toBe(750);
    expect(getExtraStardustInfo('Meowth')?.base).toBe(500);
    expect(getExtraStardustInfo('Galarian Meowth')).toBeNull();

    expect(Object.keys(REGIONAL_POKEMON_DB).length).toBe(32);
    expect(getRegionalTraitInfo('Klefki')?.area.en).toContain('France');
    expect(getRegionalTraitInfo('Mr. Mime')?.area.en).toContain('Europe');
    expect(getRegionalTraitInfo('Uxie')?.area.en).toContain('Asia');
    expect(getRegionalTraitInfo('Galarian Mr. Mime')).toBeNull();
  });

  it('classifies Tier A (high-meta) variants accurately without stripping Mega/Shadow/Gigantamax/Therian', () => {
    const shadowDialga = classifyPokemonTraits({ name: 'Shadow Dialga', bossTier: 'shadow-5' });
    expect(shadowDialga.tier).toBe('high-meta');
    expect(shadowDialga.isShadow).toBe(true);
    expect(shadowDialga.matchedVariantName).toBe('Shadow Dialga');
    expect(shadowDialga.pve?.score).toBeGreaterThanOrEqual(90);
    expect(shadowDialga.pve?.isHighMeta).toBe(true);

    const megaGengar = classifyPokemonTraits({ name: 'Mega Gengar', bossTier: 'mega' });
    expect(megaGengar.tier).toBe('high-meta');
    expect(megaGengar.isMega).toBe(true);
    expect(megaGengar.matchedVariantName).toBe('Mega Gengar');
    expect(megaGengar.pve?.score).toBeGreaterThanOrEqual(90);
    expect(megaGengar.pve?.typeRank).not.toBeNull();
    expect(megaGengar.pve!.typeRank!).toBeLessThanOrEqual(5);

    const gmaxInteleon = classifyPokemonTraits({ name: 'Gigantamax Inteleon', bossTier: '5' });
    expect(gmaxInteleon.tier).toBe('high-meta');
    expect(gmaxInteleon.isGigantamax).toBe(true);
    expect(gmaxInteleon.maxBattle?.isHighMeta).toBe(true);
    expect(gmaxInteleon.maxBattle?.attackerRank).toBe(1);
    expect(gmaxInteleon.maxBattle?.maxMove).toBe('G-Max Hydrosnipe');

    const landorusT = classifyPokemonTraits({ name: 'Landorus (Therian Forme)' });
    expect(landorusT.tier).toBe('high-meta');
    expect(landorusT.matchedVariantName).toBe('Landorus (Therian)');
    expect(landorusT.pve?.typeRank).not.toBeNull();
    expect(landorusT.pve!.typeRank!).toBeLessThanOrEqual(15);

    const thundurusT = classifyPokemonTraits({ name: 'Thundurus (Therian Forme)' });
    expect(thundurusT.tier).toBe('high-meta');
    expect(thundurusT.matchedVariantName).toBe('Thundurus (Therian)');
    expect(thundurusT.pve?.score).toBeGreaterThanOrEqual(80);
  });

  it('classifies Tier B Stardust species (Shellder, Delibird) with exact Stardust amounts', () => {
    const shellder = classifyPokemonTraits({ name: 'Shellder' });
    expect(shellder.tier).toBe('unique');
    const dustBadge = shellder.badges.find((b) => b.type === 'extra-stardust');
    expect(dustBadge?.stardustAmount).toBe(1000);
    expect(dustBadge?.label.cs).toContain('1 000');

    const delibird = classifyPokemonTraits({ name: 'Delibird' });
    expect(delibird.tier).toBe('unique');
    expect(delibird.badges.find((b) => b.type === 'extra-stardust')?.stardustAmount).toBe(500);

    const holidayDelibird = classifyPokemonTraits({ name: 'Delibird wearing holiday ribbon' });
    expect(holidayDelibird.tier).toBe('unique');
    expect(holidayDelibird.badges.some((b) => b.type === 'extra-stardust')).toBe(true);
    expect(holidayDelibird.badges.some((b) => b.type === 'costume')).toBe(true);
  });

  it('classifies Tier B Candy Farm species via evolution chains (Shroomish, Dynamax Deino, Wimpod, Starly, Tinkatink)', () => {
    const shroomish = classifyPokemonTraits({ name: 'Shroomish' });
    expect(shroomish.tier).toBe('unique');
    expect(shroomish.badges.some((b) => b.type === 'extra-stardust' && b.stardustAmount === 500)).toBe(true);
    const shroomCandy = shroomish.badges.find((b) => b.type === 'candy-farm');
    expect(shroomCandy?.targetEvolution?.name).toBe('Breloom');
    expect(shroomCandy?.label.en).toContain('Breloom');

    const dmaxDeino = classifyPokemonTraits({ name: 'Dynamax Deino', bossTier: 'max' });
    expect(dmaxDeino.tier).toBe('unique');
    expect(dmaxDeino.isHighTierBoss).toBe(false);
    expect(dmaxDeino.isLowTierBoss).toBe(true);
    expect(dmaxDeino.badges.find((b) => b.type === 'candy-farm')?.targetEvolution?.name).toBe('Hydreigon');
    expect(dmaxDeino.badges.some((b) => b.type === 'special-form')).toBe(true);

    const wimpod = classifyPokemonTraits({ name: 'Wimpod' });
    expect(wimpod.tier).toBe('unique');
    const wimpodCandy = wimpod.badges.find((b) => b.type === 'candy-farm');
    expect(wimpodCandy?.targetEvolution?.name).toBe('Golisopod');
    expect(wimpodCandy?.targetEvolution?.candies).toBe(400);
    expect(wimpodCandy?.label.en).toContain('400 Candy');

    const starly = classifyPokemonTraits({ name: 'Starly' });
    expect(starly.tier).toBe('unique');
    expect(starly.badges.find((b) => b.type === 'candy-farm')?.targetEvolution?.name).toBe('Staraptor');

    const tinkatink = classifyPokemonTraits({ name: 'Tinkatink' });
    expect(tinkatink.tier).toBe('unique');
    expect(tinkatink.badges.find((b) => b.type === 'candy-farm')?.targetEvolution?.name).toBe('Tinkaton');
  });

  it('classifies Armored Mewtwo as Tier B Costume and NEVER falsely rates it as #1 Mewtwo', () => {
    const row = findVariantRankingRow('Armored Mewtwo');
    expect(row?.name).toBe('Mewtwo (Armored)');
    expect(row?.pveScore).toBeLessThan(70);

    const armored = classifyPokemonTraits({ name: 'Armored Mewtwo' });
    expect(armored.tier).toBe('unique');
    expect(armored.isArmored).toBe(true);
    expect(armored.isCostume).toBe(true);
    expect(armored.pve?.score).toBeLessThan(70);
    expect(armored.pve?.isHighMeta).toBe(false);
    expect(armored.pve?.typeRank).toBeGreaterThan(50);
    expect(armored.pvp.isHighMeta).toBe(false);
    expect(armored.badges.some((b) => b.type === 'costume')).toBe(true);

    // Even when encountered as a 5★ raid boss, Armored Mewtwo must keep honest PvE score (< 70), not #1 Mewtwo!
    const armoredRaid = classifyPokemonTraits({ name: 'Armored Mewtwo', bossTier: '5' });
    expect(armoredRaid.isHighTierBoss).toBe(true);
    expect(armoredRaid.pve?.score).toBeLessThan(70);
    expect(armoredRaid.pve?.isHighMeta).toBe(false);
  });

  it('classifies pure filler Pokémon (Slowpoke, Plusle, Minun, Wingull) as Tier C (none)', () => {
    for (const filler of ['Slowpoke', 'Plusle', 'Minun', 'Wingull']) {
      const res = classifyPokemonTraits({ name: filler });
      expect(res.tier, `${filler} should be Tier C (none)`).toBe('none');
      expect(res.badges, `${filler} should have zero uniqueness badges`).toHaveLength(0);
    }
  });

  it('gates raid/max boss tiers strictly to 4★+ vs 1★/3★/low-tier Dynamax', () => {
    expect(isHighTierBossTier('4')).toBe(true);
    expect(isHighTierBossTier('5')).toBe(true);
    expect(isHighTierBossTier('mega')).toBe(true);
    expect(isHighTierBossTier('super-mega')).toBe(true);
    expect(isHighTierBossTier('primal')).toBe(true);
    expect(isHighTierBossTier('shadow-5')).toBe(true);
    expect(isHighTierBossTier('gigantamax')).toBe(true);
    expect(isHighTierBossTier('max-5')).toBe(true);
    expect(isHighTierBossTier('6')).toBe(true);

    expect(isHighTierBossTier('1')).toBe(false);
    expect(isHighTierBossTier('3')).toBe(false);
    expect(isHighTierBossTier('max', 'Dynamax Deino')).toBe(false);
    expect(isLowTierBossTier('1')).toBe(true);
    expect(isLowTierBossTier('3')).toBe(true);
    expect(isLowTierBossTier('max', 'Dynamax Deino')).toBe(true);
    expect(isHighTierBossTier('max', 'Gigantamax Inteleon')).toBe(true);
  });
});
