import { describe, it, expect } from 'vitest';
import { groupAnimeRelations } from '@/lib/domain/relationGroups';
import { AnimeRelation } from '@/lib/types/anime';

const sampleRelations: AnimeRelation[] = [
  { id: 'al-2', title: 'Slime OAD', relationType: 'SIDE_STORY', format: 'OVA', status: 'FINISHED', seasonYear: 2019 },
  { id: 'al-3', title: 'Slime Season 2', relationType: 'SEQUEL', format: 'TV', status: 'FINISHED', seasonYear: 2021 },
  { id: 'al-4', title: 'Slime Diaries', relationType: 'SPIN_OFF', format: 'TV', status: 'FINISHED', seasonYear: 2021 },
  { id: 'al-5', title: 'Scarlet Bond Movie', relationType: 'SIDE_STORY', format: 'MOVIE', status: 'FINISHED', seasonYear: 2022 },
  { id: 'al-1', title: 'Slime Season 1', relationType: 'PREQUEL', format: 'TV', status: 'FINISHED', seasonYear: 2018 },
  { id: 'al-6', title: 'Slime Season 3', relationType: 'SEQUEL', format: 'TV', status: 'FINISHED', seasonYear: 2024 }
];

describe('groupAnimeRelations', () => {
  it('groups relations cleanly into Prequels, Sequels, Movies, OVAs, and Spin-Offs', () => {
    const groups = groupAnimeRelations(sampleRelations);
    expect(groups.map((g) => g.key)).toEqual([
      'PREQUEL',
      'SEQUEL',
      'MOVIE',
      'OVA',
      'SPIN_OFF'
    ]);

    const sequels = groups.find((g) => g.key === 'SEQUEL');
    expect(sequels?.items.map((i) => i.title)).toEqual(['Slime Season 2', 'Slime Season 3']);

    const movies = groups.find((g) => g.key === 'MOVIE');
    expect(movies?.items.map((i) => i.title)).toEqual(['Scarlet Bond Movie']);

    const ovas = groups.find((g) => g.key === 'OVA');
    expect(ovas?.items.map((i) => i.title)).toEqual(['Slime OAD']);
  });
});
