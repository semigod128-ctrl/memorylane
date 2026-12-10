import type { AlbumCategory } from '../types';

export const EDITORIAL_PHOTOS = {
  coastalRoadtrip: '/src/assets/images/memory_coastal_roadtrip_1796841897834.jpg',
  rooftopDinner: '/src/assets/images/memory_rooftop_dinner_1796841897859.jpg',
  kyotoWalk: '/src/assets/images/memory_kyoto_walk_1796841899485.jpg',
  coffeeMorning: '/src/assets/images/memory_coffee_morning_1796841898874.jpg',
  mountainCampfire: '/src/assets/images/memory_mountain_campfire_1796841899328.jpg',
  polaroidCollage: '/src/assets/images/memory_polaroid_collage_1796841900756.jpg',
} as const;

export function getTodayMonthDay(now = new Date()): {
  isoDate: string;
  monthDay: string;
  year: number;
  readableDay: string;
} {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const readableDay = now.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  return {
    isoDate: `${year}-${month}-${day}`,
    monthDay: `${month}-${day}`,
    year,
    readableDay,
  };
}

export interface StarterSeedPayload {
  albums: Array<{
    key: string;
    title: string;
    description: string;
    category: AlbumCategory;
    coverImage: string;
  }>;
  memories: Array<{
    albumKey: string;
    title: string;
    caption: string;
    location: string;
    capturedDate: string;
    mediaUrl: string;
    aspectRatio: 'landscape' | 'portrait' | 'square';
    tags: string[];
    taggedFriends: string[];
  }>;
  secretCollection: {
    title: string;
    recipientName: string;
    occasion: 'birthday';
    revealDate: string;
    coverImage: string;
    notePrompt: string;
    starterNote: string;
  };
}

export function buildStarterSeedPayload(now = new Date()): StarterSeedPayload {
  const { monthDay, year } = getTodayMonthDay(now);
  const nextWeek = new Date(now.getTime() + 7 * 86400000);
  const revealDate = `${nextWeek.getFullYear()}-${String(nextWeek.getMonth() + 1).padStart(2, '0')}-${String(nextWeek.getDate()).padStart(2, '0')}`;

  return {
    albums: [
      {
        key: 'trips',
        title: 'Coastline & Kyoto Trips',
        description: 'Windows rolled down, late ferries, and lantern-lit alleys after rain.',
        category: 'trip',
        coverImage: EDITORIAL_PHOTOS.coastalRoadtrip,
      },
      {
        key: 'evenings',
        title: 'Rooftop Dinners & Firelight',
        description: 'Long tables, string lights, and stories that stretched past midnight.',
        category: 'party',
        coverImage: EDITORIAL_PHOTOS.rooftopDinner,
      },
      {
        key: 'rituals',
        title: 'Sunday Morning Rituals',
        description: 'Warm ceramic mugs, croissants, and unhurried weekend catch-ups.',
        category: 'everyday',
        coverImage: EDITORIAL_PHOTOS.coffeeMorning,
      },
    ],
    memories: [
      {
        albumKey: 'trips',
        title: 'Golden Hour on Highway 1',
        caption: 'Pulled over ten minutes before sunset with four thermoses of tea and the best laugh of the entire road trip.',
        location: 'Big Sur Overlook, CA',
        capturedDate: `${year - 2}-${monthDay}`,
        mediaUrl: EDITORIAL_PHOTOS.coastalRoadtrip,
        aspectRatio: 'landscape',
        tags: ['roadtrip', 'sunset', 'coastline', 'onthisday'],
        taggedFriends: ['Maya', 'Elena', 'Naomi'],
      },
      {
        albumKey: 'evenings',
        title: 'String Lights Above the City',
        caption: 'We toasted to surviving finals, new apartments, and never letting a month go by without dinner together.',
        location: 'Montmartre Rooftop',
        capturedDate: `${year - 1}-${monthDay}`,
        mediaUrl: EDITORIAL_PHOTOS.rooftopDinner,
        aspectRatio: 'landscape',
        tags: ['dinner', 'toast', 'rooftop', 'celebration'],
        taggedFriends: ['Liam', 'Clara', 'Theo', 'Maya'],
      },
      {
        albumKey: 'trips',
        title: 'Rain-Slicked Lanterns in Gion',
        caption: 'Caught in an unexpected drizzle right after ramen, yet nobody wanted to open an umbrella.',
        location: 'Kyoto, Japan',
        capturedDate: `${year - 3}-${monthDay}`,
        mediaUrl: EDITORIAL_PHOTOS.kyotoWalk,
        aspectRatio: 'portrait',
        tags: ['kyoto', 'travel', 'nightwalk', 'film'],
        taggedFriends: ['Kenji', 'Hana'],
      },
      {
        albumKey: 'rituals',
        title: 'Slow Pour-Overs at Cafe du Soleil',
        caption: 'First warm Saturday after winter—two carafes of Ethiopian beans and four flaky croissants gone in ten minutes.',
        location: 'Courtyard Terrace',
        capturedDate: `${year}-05-18`,
        mediaUrl: EDITORIAL_PHOTOS.coffeeMorning,
        aspectRatio: 'landscape',
        tags: ['coffee', 'sunday', 'morning', 'everyday'],
        taggedFriends: ['Elena', 'Liam', 'Clara'],
      },
      {
        albumKey: 'evenings',
        title: 'Alpine Ridge Campfire',
        caption: 'Lavender twilight over the peaks, wool blankets, and playing acoustic songs until only embers were left.',
        location: 'North Cascades Ridge',
        capturedDate: `${year}-09-22`,
        mediaUrl: EDITORIAL_PHOTOS.mountainCampfire,
        aspectRatio: 'landscape',
        tags: ['camping', 'mountains', 'adventure', 'twilight'],
        taggedFriends: ['Theo', 'Maya', 'Naomi'],
      },
      {
        albumKey: 'rituals',
        title: 'Developing Our Summer Film Roll',
        caption: 'Laid every print across the linen table with dried lavender and handwritten notes for the year-end box.',
        location: 'Studio Table',
        capturedDate: `${year}-11-04`,
        mediaUrl: EDITORIAL_PHOTOS.polaroidCollage,
        aspectRatio: 'portrait',
        tags: ['analog', 'scrapbook', 'polaroid', 'keepsake'],
        taggedFriends: ['Sarah', 'Maya'],
      },
    ],
    secretCollection: {
      title: 'Twenty-Fifth Birthday Keepsake Box',
      recipientName: 'Maya',
      occasion: 'birthday',
      revealDate,
      coverImage: EDITORIAL_PHOTOS.polaroidCollage,
      notePrompt: 'Drop a favorite candid frame and a short note for Maya before we unlock this box at dinner.',
      starterNote: 'Remember when we drove three hours just to watch the tide come in? Wishing you the brightest year ahead.',
    },
  };
}
