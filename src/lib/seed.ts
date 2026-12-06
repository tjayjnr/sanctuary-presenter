import type { Branding, GivingInfo, Library, Song } from '../types';
import { nextSunday, uid } from './util';

// Public-domain hymns so the library is not empty on first run.
const hymn = (title: string, author: string, text: string, arrangement = ''): Song => ({
  id: uid('song_'),
  title,
  author,
  copyright: 'Public Domain',
  ccli: '',
  key: '',
  text: text.trim(),
  arrangement,
  linesPerSlide: 4,
  updatedAt: Date.now(),
});

export function seedLibrary(): Library {
  const songs: Song[] = [
    hymn('Amazing Grace', 'John Newton', `
[Verse 1]
Amazing grace! How sweet the sound
That saved a wretch like me!
I once was lost, but now am found;
Was blind, but now I see.

[Verse 2]
'Twas grace that taught my heart to fear,
And grace my fears relieved;
How precious did that grace appear
The hour I first believed.

[Verse 3]
Through many dangers, toils and snares,
I have already come;
'Tis grace hath brought me safe thus far,
And grace will lead me home.

[Verse 4]
When we've been there ten thousand years,
Bright shining as the sun,
We've no less days to sing God's praise
Than when we'd first begun.`),
    hymn('Holy, Holy, Holy', 'Reginald Heber', `
[Verse 1]
Holy, holy, holy! Lord God Almighty!
Early in the morning our song shall rise to Thee;
Holy, holy, holy, merciful and mighty!
God in three Persons, blessed Trinity!

[Verse 2]
Holy, holy, holy! All the saints adore Thee,
Casting down their golden crowns around the glassy sea;
Cherubim and seraphim falling down before Thee,
Which wert, and art, and evermore shalt be.

[Verse 3]
Holy, holy, holy! Though the darkness hide Thee,
Though the eye of sinful man Thy glory may not see;
Only Thou art holy; there is none beside Thee,
Perfect in power, in love, and purity.`),
    hymn('It Is Well With My Soul', 'Horatio G. Spafford', `
[Verse 1]
When peace like a river attendeth my way,
When sorrows like sea billows roll;
Whatever my lot, Thou hast taught me to say,
It is well, it is well with my soul.

[Chorus]
It is well
With my soul,
It is well, it is well with my soul.

[Verse 2]
Though Satan should buffet, though trials should come,
Let this blest assurance control,
That Christ has regarded my helpless estate,
And hath shed His own blood for my soul.

[Verse 3]
My sin, oh, the bliss of this glorious thought!
My sin, not in part but the whole,
Is nailed to the cross, and I bear it no more,
Praise the Lord, praise the Lord, O my soul!`, 'V1 C V2 C V3 C'),
    hymn('Blessed Assurance', 'Fanny J. Crosby', `
[Verse 1]
Blessed assurance, Jesus is mine!
O what a foretaste of glory divine!
Heir of salvation, purchase of God,
Born of His Spirit, washed in His blood.

[Chorus]
This is my story, this is my song,
Praising my Savior all the day long;
This is my story, this is my song,
Praising my Savior all the day long.

[Verse 2]
Perfect submission, perfect delight,
Visions of rapture now burst on my sight;
Angels descending bring from above
Echoes of mercy, whispers of love.

[Verse 3]
Perfect submission, all is at rest;
I in my Savior am happy and blest,
Watching and waiting, looking above,
Filled with His goodness, lost in His love.`, 'V1 C V2 C V3 C'),
  ];
  const serviceId = uid('svc_');
  return {
    version: 1,
    songs,
    themes: [],
    services: [
      {
        id: serviceId,
        name: 'Sunday Service',
        date: nextSunday(),
        items: [
          { id: uid('it_'), type: 'countdown', seconds: 300, label: 'Service begins in' },
          { id: uid('it_'), type: 'header', title: 'Praise & Worship' },
          { id: uid('it_'), type: 'song', songId: songs[0].id },
          { id: uid('it_'), type: 'song', songId: songs[3].id },
          { id: uid('it_'), type: 'header', title: 'The Word' },
          { id: uid('it_'), type: 'scripture', version: 'KJV', ref: { book: 42, chapter: 3, verseStart: 16, verseEnd: 17 } },
          { id: uid('it_'), type: 'slides', title: 'Announcements', body: 'Welcome!\nWe are glad you are here\n---\nMidweek Bible Study\nWednesday at 7:00 PM' },
        ],
      },
    ],
    currentServiceId: serviceId,
    media: [],
    settings: {
      outputs: [
        { id: 'out_main', name: 'Main Screen', kind: 'audience', displayId: '', enabled: false, audio: true, lowerThird: false },
        { id: 'out_stage', name: 'Stage Display', kind: 'stage', displayId: '', enabled: false, audio: false, lowerThird: false },
      ],
      songThemeId: 'th_glory',
      scriptureThemeId: 'th_scripture_gold',
      bibleVersion: 'KJV',
      installedBibles: [],
      versesPerSlide: 1,
      clickGoesLive: false,
      showSongFooter: true,
      uiTheme: 'system',
      uiAccent: '',
      bookOrder: 'canonical',
      redLetter: false,
      branding: defaultBranding(),
      giving: defaultGiving(),
    },
  };
}

export function defaultBranding(): Branding {
  return { logoMediaId: '', churchName: '', style: 'logo', position: 'right', size: 110, opacity: 0.9, onSongs: false, onScripture: false, onSlides: true, onGiving: true };
}

export function defaultGiving(): GivingInfo {
  return {
    title: 'Ways to Give',
    subtitle: 'Thank you for your generosity',
    methods: [
      { id: 'g_bank', label: 'Bank transfer', detail: 'Bank name\nAccount name\nAccount number\nRouting number', qr: '' },
      { id: 'g_zelle', label: 'Zelle', detail: 'giving@yourchurch.org', qr: '' },
      { id: 'g_online', label: 'Give online', detail: 'yourchurch.org/give', qr: 'https://yourchurch.org/give' },
    ],
    footer: 'Every gift helps us serve our church and community.',
  };
}
