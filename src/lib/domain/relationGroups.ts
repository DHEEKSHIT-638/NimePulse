import { AnimeRelation } from '../types/anime';

export type RelationCategoryKey =
  | 'PREQUEL'
  | 'SEQUEL'
  | 'MOVIE'
  | 'OVA'
  | 'PARENT'
  | 'SIDE_STORY'
  | 'SPIN_OFF'
  | 'OTHER';

export interface RelationGroup {
  key: RelationCategoryKey;
  label: string;
  accentClass: string;
  badgeClass: string;
  items: AnimeRelation[];
}

const CATEGORY_ORDER: {
  key: RelationCategoryKey;
  label: string;
  accentClass: string;
  badgeClass: string;
}[] = [
  {
    key: 'PREQUEL',
    label: 'Prequels',
    accentClass: 'text-amber-300 border-amber-500/30 bg-amber-950/35',
    badgeClass: 'bg-amber-950/75 text-amber-200 border-amber-500/45'
  },
  {
    key: 'SEQUEL',
    label: 'Sequels',
    accentClass: 'text-cyan-300 border-cyan-500/30 bg-cyan-950/35',
    badgeClass: 'bg-cyan-950/75 text-cyan-200 border-cyan-500/45'
  },
  {
    key: 'MOVIE',
    label: 'Movies',
    accentClass: 'text-rose-300 border-rose-500/30 bg-rose-950/35',
    badgeClass: 'bg-rose-950/75 text-rose-200 border-rose-500/45'
  },
  {
    key: 'OVA',
    label: 'OVAs',
    accentClass: 'text-fuchsia-300 border-fuchsia-500/30 bg-fuchsia-950/35',
    badgeClass: 'bg-fuchsia-950/75 text-fuchsia-200 border-fuchsia-500/45'
  },
  {
    key: 'PARENT',
    label: 'Main Series & Alternate',
    accentClass: 'text-emerald-300 border-emerald-500/30 bg-emerald-950/35',
    badgeClass: 'bg-emerald-950/75 text-emerald-200 border-emerald-500/45'
  },
  {
    key: 'SIDE_STORY',
    label: 'Side Stories',
    accentClass: 'text-indigo-300 border-indigo-500/30 bg-indigo-950/35',
    badgeClass: 'bg-indigo-950/75 text-indigo-200 border-indigo-500/45'
  },
  {
    key: 'SPIN_OFF',
    label: 'Spin-Offs',
    accentClass: 'text-violet-300 border-violet-500/30 bg-violet-950/35',
    badgeClass: 'bg-violet-950/75 text-violet-200 border-violet-500/45'
  },
  {
    key: 'OTHER',
    label: 'Specials & Others',
    accentClass: 'text-slate-300 border-white/15 bg-white/[0.04]',
    badgeClass: 'bg-white/[0.08] text-slate-300 border-white/15'
  }
];

export function resolveRelationCategoryKey(rel: AnimeRelation): RelationCategoryKey {
  if (rel.format === 'MOVIE') return 'MOVIE';
  if (rel.format === 'OVA') return 'OVA';
  switch (rel.relationType) {
    case 'PREQUEL':
      return 'PREQUEL';
    case 'SEQUEL':
      return 'SEQUEL';
    case 'PARENT':
    case 'ALTERNATIVE':
      return 'PARENT';
    case 'SIDE_STORY':
      return 'SIDE_STORY';
    case 'SPIN_OFF':
      return 'SPIN_OFF';
    default:
      return 'OTHER';
  }
}

export function groupAnimeRelations(relations: AnimeRelation[]): RelationGroup[] {
  const buckets = new Map<RelationCategoryKey, AnimeRelation[]>();
  for (const rel of relations) {
    const key = resolveRelationCategoryKey(rel);
    const list = buckets.get(key);
    if (list) {
      list.push(rel);
    } else {
      buckets.set(key, [rel]);
    }
  }

  const groups: RelationGroup[] = [];
  for (const meta of CATEGORY_ORDER) {
    const items = buckets.get(meta.key);
    if (!items || items.length === 0) continue;
    // Sort chronologically inside each category block when years are available
    const sorted = [...items].sort((a, b) => (a.seasonYear ?? 9999) - (b.seasonYear ?? 9999));
    groups.push({
      key: meta.key,
      label: meta.label,
      accentClass: meta.accentClass,
      badgeClass: meta.badgeClass,
      items: sorted
    });
  }

  return groups;
}
