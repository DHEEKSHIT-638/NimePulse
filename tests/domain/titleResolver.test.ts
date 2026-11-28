import { describe, it, expect } from 'vitest';
import {
  extractEnglishFromSynonyms,
  resolveDisplayTitle,
  resolveSubtitle,
  isBrokenMockImageUrl
} from '@/lib/domain/titleResolver';
import { MOCK_ANIME_CATALOG } from '@/lib/providers/mockCatalog';

describe('Title Resolution & Image Integrity', () => {
  it('extracts valid English titles from AniList synonyms while rejecting Romaji and European languages', () => {
    expect(
      extractEnglishFromSynonyms(
        [
          'Frieren: Beyond Journey’s End Season 3 Golden Land Arc',
          '葬送のフリーレン 第3期【黄金郷編】',
          'Sousou no Frieren 3rd Season [Ougonkyou-hen]'
        ],
        'Sousou no Frieren 3rd Season'
      )
    ).toBe('Frieren: Beyond Journey’s End Season 3 Golden Land Arc');

    expect(
      extractEnglishFromSynonyms(
        [
          "Les Carnets de l'Apothicaire Saison 3",
          'Die Tagebücher der Apothekerin Season 3'
        ],
        'Kusuriya no Hitorigoto 3rd Season'
      )
    ).toBeNull();

    expect(
      extractEnglishFromSynonyms(
        ['The Exiled Merchant Saves the World with the Power of Gold'],
        'Tsuihou Sareta Shounin wa Kin no Chikara de Sekai wo Sukuu'
      )
    ).toBe('The Exiled Merchant Saves the World with the Power of Gold');
  });

  it('resolves display title cleanly according to user language preference', () => {
    const sample = {
      canonicalTitle: 'Kusuriya no Hitorigoto 3rd Season',
      titles: {
        romaji: 'Kusuriya no Hitorigoto 3rd Season',
        english: 'The Apothecary Diaries Season 3',
        native: '薬屋のひとりごと 第3期',
        synonyms: []
      }
    };

    expect(resolveDisplayTitle(sample, 'english')).toBe('The Apothecary Diaries Season 3');
    expect(resolveDisplayTitle(sample, 'romaji')).toBe('Kusuriya no Hitorigoto 3rd Season');
    expect(resolveDisplayTitle(sample, 'native')).toBe('薬屋のひとりごと 第3期');
  });

  it('falls back to English synonym when english field is null', () => {
    const sample = {
      canonicalTitle: 'Yi Nian Yongheng 4',
      titles: {
        romaji: 'Yi Nian Yongheng 4',
        english: null,
        native: '一念永恒 第4季',
        synonyms: ['A Will Eternal 4', '一念永恒 完结季']
      }
    };

    expect(resolveDisplayTitle(sample, 'english')).toBe('A Will Eternal 4');
    expect(resolveSubtitle(sample, 'A Will Eternal 4', 'english')).toContain('Yi Nian Yongheng 4');
  });

  it('ensures MOCK_ANIME_CATALOG contains zero known broken image URLs', () => {
    for (const work of MOCK_ANIME_CATALOG) {
      expect(isBrokenMockImageUrl(work.coverImage.large)).toBe(false);
      if (work.bannerImage) {
        expect(isBrokenMockImageUrl(work.bannerImage)).toBe(false);
      }
    }
  });
});
