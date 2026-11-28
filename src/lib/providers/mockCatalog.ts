import { AnimeWork } from '../types/anime';

const nowUtcSec = Math.floor(Date.now() / 1000);

export const MOCK_ANIME_CATALOG: AnimeWork[] = [
  {
    id: 'al-195516',
    externalIds: { anilist: 195516, mal: 59000 },
    canonicalTitle: 'The Apothecary Diaries Season 3',
    titles: {
      romaji: 'Kusuriya no Hitorigoto 3rd Season',
      english: 'The Apothecary Diaries Season 3',
      native: '薬屋のひとりごと 第3期',
      synonyms: ['Apothecary Diaries S3', 'Kusuriya S3']
    },
    format: 'TV',
    status: 'RELEASING',
    synopsis: 'Maomao returns to the imperial court where poison, court politics, and hidden intrigues continue to challenge her deduction and herbal knowledge.',
    coverImage: {
      extraLarge: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx195516-MJpUZlOberqH.jpg',
      large: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx195516-MJpUZlOberqH.jpg',
      medium: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx195516-MJpUZlOberqH.jpg',
      color: '#06b6d4'
    },
    bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/195516-B5M0cPaQbQXI.jpg',
    genres: ['Mystery', 'Drama', 'Historical'],
    studios: ['TOHO animation STUDIO', 'OLM'],
    episodesAnnounced: 12,
    episodeCountCertainty: 'CONFIRMED',
    episodesAiredCount: 4,
    latestAiredEpisode: 4,
    nextEpisode: {
      episodeNumber: 5,
      airingAtUnix: nowUtcSec + 86400 * 2, // Airs in 2 days
      certainty: 'CONFIRMED'
    },
    broadcast: {
      dayOfWeek: 'Friday',
      timeJST: '23:00',
      timezone: 'Asia/Tokyo',
      standardAirHour: 23,
      standardAirMinute: 0
    },
    seasons: [
      {
        seasonId: 'season-1',
        animeId: 'al-195516',
        seasonName: 'Season 1',
        seasonPeriod: 'FALL',
        seasonYear: 2023,
        announcedEpisodeCount: 24,
        episodeCountCertainty: 'CONFIRMED',
        status: 'FINISHED',
        startDate: '2023-10-22',
        endDate: '2024-03-23'
      },
      {
        seasonId: 'season-2',
        animeId: 'al-195516',
        seasonName: 'Season 2',
        seasonPeriod: 'WINTER',
        seasonYear: 2025,
        announcedEpisodeCount: 24,
        episodeCountCertainty: 'CONFIRMED',
        status: 'FINISHED',
        startDate: '2025-01-10',
        endDate: '2025-06-20'
      },
      {
        seasonId: 'season-3',
        animeId: 'al-195516',
        seasonName: 'Season 3',
        seasonPeriod: 'FALL',
        seasonYear: 2026,
        announcedEpisodeCount: 12,
        episodeCountCertainty: 'CONFIRMED',
        status: 'RELEASING',
        startDate: '2026-10-02',
        endDate: null
      }
    ],
    episodes: [
      {
        id: 'ep-195516-1',
        animeId: 'al-195516',
        episodeNumber: 1,
        title: 'The Autumn Feast of Secrets',
        airDateUtc: '2026-10-02T14:00:00Z',
        airingAtUnix: nowUtcSec - 86400 * 20,
        isAired: true,
        isSpecial: false,
        provenance: { source: 'anilist', externalId: 'ep1', retrievedAt: new Date().toISOString(), lastVerifiedAt: new Date().toISOString(), confidence: 'CONFIRMED' }
      },
      {
        id: 'ep-195516-2',
        animeId: 'al-195516',
        episodeNumber: 2,
        title: 'A Drop of Bitter Almond',
        airDateUtc: '2026-10-09T14:00:00Z',
        airingAtUnix: nowUtcSec - 86400 * 13,
        isAired: true,
        isSpecial: false,
        provenance: { source: 'anilist', externalId: 'ep2', retrievedAt: new Date().toISOString(), lastVerifiedAt: new Date().toISOString(), confidence: 'CONFIRMED' }
      },
      {
        id: 'ep-195516-3',
        animeId: 'al-195516',
        episodeNumber: 3,
        title: 'The Physician Whispers',
        airDateUtc: '2026-10-16T14:00:00Z',
        airingAtUnix: nowUtcSec - 86400 * 6,
        isAired: true,
        isSpecial: false,
        provenance: { source: 'anilist', externalId: 'ep3', retrievedAt: new Date().toISOString(), lastVerifiedAt: new Date().toISOString(), confidence: 'CONFIRMED' }
      },
      {
        id: 'ep-195516-4',
        animeId: 'al-195516',
        episodeNumber: 4,
        title: 'Silver Needle Test',
        airDateUtc: '2026-10-23T14:00:00Z',
        airingAtUnix: nowUtcSec - 3600,
        isAired: true,
        isSpecial: false,
        provenance: { source: 'anilist', externalId: 'ep4', retrievedAt: new Date().toISOString(), lastVerifiedAt: new Date().toISOString(), confidence: 'CONFIRMED' }
      },
      {
        id: 'ep-195516-5',
        animeId: 'al-195516',
        episodeNumber: 5,
        title: 'The Concubine Jade',
        airDateUtc: new Date((nowUtcSec + 86400 * 2) * 1000).toISOString(),
        airingAtUnix: nowUtcSec + 86400 * 2,
        isAired: false,
        isSpecial: false,
        provenance: { source: 'anilist', externalId: 'ep5', retrievedAt: new Date().toISOString(), lastVerifiedAt: new Date().toISOString(), confidence: 'CONFIRMED' }
      }
    ],
    relations: [
      {
        id: 'al-170553',
        relationType: 'PREQUEL',
        title: 'The Apothecary Diaries Season 2',
        format: 'TV',
        status: 'FINISHED'
      }
    ],
    externalLinks: [
      { site: 'Crunchyroll', url: 'https://www.crunchyroll.com/series/G3KHEVDJ7/the-apothecary-diaries' }
    ],
    provenance: {
      source: 'anilist',
      externalId: '195516',
      retrievedAt: new Date().toISOString(),
      lastVerifiedAt: new Date().toISOString(),
      confidence: 'CONFIRMED'
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'al-21',
    externalIds: { anilist: 21, mal: 21 },
    canonicalTitle: 'ONE PIECE',
    titles: {
      romaji: 'ONE PIECE',
      english: 'ONE PIECE',
      native: 'ONE PIECE',
      synonyms: ['OP', 'Straw Hat Pirates']
    },
    format: 'TV',
    status: 'RELEASING',
    synopsis: 'Monkey D. Luffy sets sail with his crew on the Grand Line to discover Gol D. Roger supreme treasure and claim the title of Pirate King.',
    coverImage: {
      extraLarge: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx21-ELSYx3yMPcKM.jpg',
      large: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx21-ELSYx3yMPcKM.jpg',
      medium: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx21-ELSYx3yMPcKM.jpg',
      color: '#f59e0b'
    },
    bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/21-wf37VakJmZqs.jpg',
    genres: ['Action', 'Adventure', 'Comedy', 'Fantasy'],
    studios: ['Toei Animation'],
    episodesAnnounced: null, // UNANNOUNCED - continuous long runner!
    episodeCountCertainty: 'UNANNOUNCED',
    episodesAiredCount: 1180,
    latestAiredEpisode: 1180,
    nextEpisode: {
      episodeNumber: 1181,
      airingAtUnix: nowUtcSec + 86400 * 3 + 1800,
      certainty: 'CONFIRMED'
    },
    broadcast: {
      dayOfWeek: 'Sunday',
      timeJST: '09:30',
      timezone: 'Asia/Tokyo',
      standardAirHour: 9,
      standardAirMinute: 30
    },
    seasons: [],
    episodes: [],
    relations: [],
    externalLinks: [
      { site: 'Crunchyroll', url: 'https://www.crunchyroll.com/series/GRMG8ZQZR/one-piece' },
      { site: 'Netflix', url: 'https://www.netflix.com/title/80107103' }
    ],
    provenance: {
      source: 'anilist',
      externalId: '21',
      retrievedAt: new Date().toISOString(),
      lastVerifiedAt: new Date().toISOString(),
      confidence: 'CONFIRMED'
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'al-154587',
    externalIds: { anilist: 154587, mal: 52991 },
    canonicalTitle: 'Frieren: Beyond Journey’s End',
    titles: {
      romaji: 'Sousou no Frieren',
      english: 'Frieren: Beyond Journey’s End',
      native: '葬送のフリーレン',
      synonyms: ['Frieren at the Funeral']
    },
    format: 'TV',
    status: 'FINISHED',
    synopsis: 'The demon king has been defeated, and the victorious hero party returns home before disbanding. But for the elf Frieren, time passes differently.',
    coverImage: {
      extraLarge: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587-qQTzQnEJJ3oB.jpg',
      large: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587-qQTzQnEJJ3oB.jpg',
      medium: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx154587-qQTzQnEJJ3oB.jpg',
      color: '#10b981'
    },
    bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/154587-ivXNJ23SM1xB.jpg',
    genres: ['Adventure', 'Drama', 'Fantasy'],
    studios: ['Madhouse'],
    episodesAnnounced: 28,
    episodeCountCertainty: 'CONFIRMED',
    episodesAiredCount: 28,
    latestAiredEpisode: 28,
    nextEpisode: null,
    broadcast: {
      dayOfWeek: 'Friday',
      timeJST: '23:00',
      timezone: 'Asia/Tokyo',
      standardAirHour: 23,
      standardAirMinute: 0
    },
    seasons: [],
    episodes: [],
    relations: [
      {
        id: 'al-182390',
        relationType: 'SEQUEL',
        title: 'Frieren: Beyond Journey’s End Season 2',
        format: 'TV',
        status: 'NOT_YET_RELEASED'
      }
    ],
    externalLinks: [
      { site: 'Crunchyroll', url: 'https://www.crunchyroll.com/series/GG5H5XMQ5/frieren-beyond-journeys-end' }
    ],
    provenance: {
      source: 'anilist',
      externalId: '154587',
      retrievedAt: new Date().toISOString(),
      lastVerifiedAt: new Date().toISOString(),
      confidence: 'CONFIRMED'
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'al-176496',
    externalIds: { anilist: 176496, mal: 58567 },
    canonicalTitle: 'Solo Leveling Season 2: Arise from the Shadow',
    titles: {
      romaji: 'Ore dake Level Up na Ken Season 2: Arise from the Shadow',
      english: 'Solo Leveling Season 2: Arise from the Shadow',
      native: '俺だけレベルアップな件 Season 2 -Arise from the Shadow-',
      synonyms: ['Solo Leveling 2', 'Na Honjaman Rebeleop 2']
    },
    format: 'TV',
    status: 'RELEASING',
    synopsis: 'Sung Jinwoo faces the monarch crisis as the gates escalate worldwide. With his shadow army growing, humanity watches the Shadow Monarch rise.',
    coverImage: {
      extraLarge: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx176496-9BDMjAZGEbq4.png',
      large: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx176496-9BDMjAZGEbq4.png',
      medium: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx176496-9BDMjAZGEbq4.png',
      color: '#8b5cf6'
    },
    bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/176496-5oY4k2NRqlYs.jpg',
    genres: ['Action', 'Adventure', 'Fantasy'],
    studios: ['A-1 Pictures'],
    episodesAnnounced: 13,
    episodeCountCertainty: 'CONFIRMED',
    episodesAiredCount: 3,
    latestAiredEpisode: 3,
    nextEpisode: {
      episodeNumber: 4,
      airingAtUnix: nowUtcSec + 86400 * 1, // Airs in 1 day
      certainty: 'CONFIRMED',
      sourceNote: 'Episode broadcast confirmed on TOKYO MX'
    },
    broadcast: {
      dayOfWeek: 'Saturday',
      timeJST: '24:00', // Midnight / 00:00 JST
      timezone: 'Asia/Tokyo',
      standardAirHour: 24,
      standardAirMinute: 0
    },
    seasons: [],
    episodes: [],
    relations: [
      {
        id: 'al-151807',
        relationType: 'PREQUEL',
        title: 'Solo Leveling Season 1',
        format: 'TV',
        status: 'FINISHED'
      }
    ],
    externalLinks: [
      { site: 'Crunchyroll', url: 'https://www.crunchyroll.com/series/GDKH4EX0M/solo-leveling' }
    ],
    provenance: {
      source: 'anilist',
      externalId: '176496',
      retrievedAt: new Date().toISOString(),
      lastVerifiedAt: new Date().toISOString(),
      confidence: 'CONFIRMED'
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'al-178028',
    externalIds: { anilist: 178028, mal: 58852 },
    canonicalTitle: 'Demon Slayer: Kimetsu no Yaiba Infinity Castle Arc',
    titles: {
      romaji: 'Kimetsu no Yaiba: Mugen Jou-hen',
      english: 'Demon Slayer: Kimetsu no Yaiba Infinity Castle Arc',
      native: '鬼滅の刃 無限城編',
      synonyms: ['Kimetsu no Yaiba Movie Trilogy']
    },
    format: 'MOVIE',
    status: 'NOT_YET_RELEASED',
    synopsis: 'The Demon Slayer Corps plunges into the Infinity Castle for the ultimate battle against Kibutsuji Muzan and the Upper Rank demons.',
    coverImage: {
      extraLarge: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx178788-zm3gtpB9TpRt.jpg',
      large: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx178788-zm3gtpB9TpRt.jpg',
      medium: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx178788-zm3gtpB9TpRt.jpg',
      color: '#f43f5e'
    },
    bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/178788-tSHb5MiaNBNL.jpg',
    genres: ['Action', 'Fantasy', 'Supernatural'],
    studios: ['ufotable'],
    episodesAnnounced: 3, // Trilogy of films
    episodeCountCertainty: 'CONFIRMED',
    episodesAiredCount: 0,
    latestAiredEpisode: null,
    nextEpisode: null,
    broadcast: {
      dayOfWeek: null,
      timeJST: null,
      timezone: 'Asia/Tokyo',
      standardAirHour: null,
      standardAirMinute: null
    },
    seasons: [],
    episodes: [],
    relations: [],
    externalLinks: [],
    provenance: {
      source: 'anilist',
      externalId: '178028',
      retrievedAt: new Date().toISOString(),
      lastVerifiedAt: new Date().toISOString(),
      confidence: 'CONFIRMED'
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'al-171018',
    externalIds: { anilist: 171018, mal: 57334 },
    canonicalTitle: 'DanDaDan Season 2',
    titles: {
      romaji: 'DanDaDan 2nd Season',
      english: 'DanDaDan Season 2',
      native: 'ダンダダン 第2期',
      synonyms: ['Dandadan S2']
    },
    format: 'TV',
    status: 'NOT_YET_RELEASED',
    synopsis: 'Momo and Okarun continue their supernatural clash with subterranean aliens, yokai, and psychic curses in the cursed realm.',
    coverImage: {
      extraLarge: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx171018-60q1B6GK2Ghb.jpg',
      large: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx171018-60q1B6GK2Ghb.jpg',
      medium: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx171018-60q1B6GK2Ghb.jpg',
      color: '#06b6d4'
    },
    bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/171018-SpwPNAduszXl.jpg',
    genres: ['Action', 'Comedy', 'Sci-Fi', 'Supernatural'],
    studios: ['Science SARU'],
    episodesAnnounced: null, // Still unannounced!
    episodeCountCertainty: 'UNANNOUNCED',
    episodesAiredCount: 0,
    latestAiredEpisode: null,
    nextEpisode: null,
    broadcast: {
      dayOfWeek: 'Thursday',
      timeJST: '24:26',
      timezone: 'Asia/Tokyo',
      standardAirHour: 24,
      standardAirMinute: 26
    },
    seasons: [],
    episodes: [],
    relations: [],
    externalLinks: [
      { site: 'Crunchyroll', url: 'https://www.crunchyroll.com/series/GG5H5XQ5/dandadan' },
      { site: 'Netflix', url: 'https://www.netflix.com/title/81736884' }
    ],
    provenance: {
      source: 'anilist',
      externalId: '171018',
      retrievedAt: new Date().toISOString(),
      lastVerifiedAt: new Date().toISOString(),
      confidence: 'REPORTED'
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];
