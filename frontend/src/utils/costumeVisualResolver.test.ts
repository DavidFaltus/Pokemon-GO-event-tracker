import { describe, it, expect } from 'vitest';
import {
  resolveCostumeVisual,
  normalizeCostumeSlug,
  getLocalizedCostumeBadge,
} from './costumeVisualResolver';

describe('costumeVisualResolver', () => {
  it('normalizes costume slugs consistently with backend key format', () => {
    expect(normalizeCostumeSlug('holiday attire')).toBe('holiday-attire');
    expect(normalizeCostumeSlug('wearing a party top hat')).toBe('party-top-hat');
    expect(normalizeCostumeSlug('with flower crown')).toBe('flower-crown');
  });

  it('resolves active Holiday event costumes across all 4 languages', () => {
    const sudo = resolveCostumeVisual({ pokemonName: 'Sudowoodo wearing holiday attire' });
    expect(sudo).not.toBeNull();
    expect(sudo?.costumeSlug).toBe('holiday-attire');
    expect(sudo?.overlayIcon).toBe('/images/costumes/holiday-hat.svg');
    expect(sudo?.localizedLabel.cs).toBe('Vánoční kostým');
    expect(sudo?.localizedLabel.en).toBe('Holiday Attire');
    expect(sudo?.localizedLabel.ja).toBe('ホリデー衣装');
    expect(sudo?.localizedLabel.ru).toBe('Праздничный костюм');
    expect(getLocalizedCostumeBadge(sudo, 'cs', 'short')).toBe('Vánoční');

    const charja = resolveCostumeVisual({
      pokemonName: 'Charjabug',
      costumeLabel: 'holiday attire',
    });
    expect(charja?.overlayIcon).toBe('/images/costumes/holiday-hat.svg');
    expect(charja?.costumeSlug).toBe('holiday-attire');
  });

  it('resolves party hat, flower crown, witch hat, sunglasses, scarf, sun/moon crown, cowboy, detective, nightcap, scuba, balloons, regional shirt, armor/clone', () => {
    expect(resolveCostumeVisual({ pokemonName: 'Pikachu wearing a party top hat' })?.overlayIcon).toBe(
      '/images/costumes/party-hat.svg'
    );
    expect(resolveCostumeVisual({ pokemonName: 'Eevee wearing a flower crown' })?.overlayIcon).toBe(
      '/images/costumes/flower-crown.svg'
    );
    expect(resolveCostumeVisual({ pokemonName: 'Pikachu wearing a witch hat' })?.overlayIcon).toBe(
      '/images/costumes/witch-hat.svg'
    );
    expect(resolveCostumeVisual({ pokemonName: 'Squirtle wearing sunglasses' })?.overlayIcon).toBe(
      '/images/costumes/sunglasses.svg'
    );
    expect(resolveCostumeVisual({ pokemonName: 'Spheal wearing a red scarf' })?.overlayIcon).toBe(
      '/images/costumes/scarf-ribbon.svg'
    );
    expect(resolveCostumeVisual({ pokemonName: 'Sun Crown Pikachu' })?.overlayIcon).toBe(
      '/images/costumes/sun-moon-crown.svg'
    );
    expect(resolveCostumeVisual({ pokemonName: 'Pikachu wearing an amethyst crown' })?.overlayIcon).toBe(
      '/images/costumes/crown.svg'
    );
    expect(resolveCostumeVisual({ pokemonName: 'Snorlax wearing a cowboy hat' })?.overlayIcon).toBe(
      '/images/costumes/cowboy-hat.svg'
    );
    expect(resolveCostumeVisual({ pokemonName: 'Detective Pikachu' })?.overlayIcon).toBe(
      '/images/costumes/detective-hat.svg'
    );
    expect(resolveCostumeVisual({ pokemonName: 'Snorlax wearing a nightcap' })?.overlayIcon).toBe(
      '/images/costumes/sleep-cap.svg'
    );
    expect(resolveCostumeVisual({ pokemonName: 'Pikachu wearing a scuba outfit' })?.overlayIcon).toBe(
      '/images/costumes/scuba-snorkel.svg'
    );
    expect(resolveCostumeVisual({ pokemonName: 'Flying Pikachu' })?.overlayIcon).toBe(
      '/images/costumes/balloons.svg'
    );
    expect(resolveCostumeVisual({ pokemonName: 'Pikachu wearing a batik shirt' })?.overlayIcon).toBe(
      '/images/costumes/tropical-shirt.svg'
    );
    expect(resolveCostumeVisual({ pokemonName: 'Pikachu wearing a cake hat' })?.overlayIcon).toBe(
      '/images/costumes/cake-anniversary.svg'
    );
    expect(resolveCostumeVisual({ pokemonName: 'Pikachu wearing a explorer hat' })?.overlayIcon).toBe(
      '/images/costumes/explorer-hat.svg'
    );
    expect(resolveCostumeVisual({ pokemonName: 'Armored Mewtwo' })?.overlayIcon).toBe(
      '/images/costumes/armor-clone.svg'
    );
    expect(resolveCostumeVisual({ pokemonName: 'Clone Venusaur' })?.overlayIcon).toBe(
      '/images/costumes/armor-clone.svg'
    );
  });

  it('returns null for non-costume Pokémon unless forceCostume is set', () => {
    expect(resolveCostumeVisual({ pokemonName: 'Charizard' })).toBeNull();
    expect(resolveCostumeVisual({ pokemonName: 'Paldean Wooper' })).toBeNull();
    const forced = resolveCostumeVisual({ pokemonName: 'Paldean Wooper', forceCostume: true });
    expect(forced?.overlayIcon).toBe('/images/costumes/costume-star.svg');
    expect(forced?.shortBadge.en).toBe('COSTUME');
  });
});
