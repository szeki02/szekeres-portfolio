// The theme song of each part of the page, in page order. A song starts when its section takes over the
// screen and lasts until the next section that has one.
// To fill a slot: put the recording in assets/audio/songs/ and write its file name and title here.
//   section  id of the section in index.html
//   title    shown in the player
//   by       artist or source, shown after the title (may stay empty)
//   rights   optional: who holds the rights, for the list at the end of the page, if that is not `by`
//   file     file name inside assets/audio/songs/
//   again    optional: another recording in assets/audio/songs/ to go on with once the first has ended, over and over;
//            without it the song repeats
//   level    optional: evens out loud and quiet recordings, 1 = as recorded
//   under    optional, for a song with a hushed opening: how long the song before it lingers beneath, in seconds
//            (about a third of its volume is left after this long)
//   beat     optional: a later part of the song where the beat comes in
//            at: where it starts, in seconds; phrase: the length of the song's repeating phrase, so a jump
//            lands on the same notes and only the beat is heard coming in or dropping out
//            on / off: further sections the song plays in, with the beat and held in the quiet part before it
// While a slot has no file, the song before it plays on.
export const SONGS = [
  { section: 'top',      title: 'Main Menu', by: 'Ace Combat 7', rights: 'Project Aces', file: 'ace-combat-7-main-menu.mp3',
    beat: { at: 76.8, phrase: 19.20115, on: ['about', 'contact'], off: ['experience'] } },   // from 1:17
  { section: 'studio5',  title: 'Digital Love', by: 'Daft Punk', file: 'digital-love-instrumental.mp3', level: 0.73 },   // instrumental, cut to start at 0:08
  { section: 'studio4',  title: 'Camp Approach', by: 'Chris Remo', file: 'camp-approach.mp3', level: 1.3, under: 2.4 },
  { section: 'cameroon', title: 'Potential', by: 'Alfa Mist', file: 'potential.mp3', level: 0.46 },
  { section: 'garden',   title: 'Dead Metal', by: 'Rhys Lindsay', file: 'dead-metal.mp3', level: 0.64, under: 2.2 },
  { section: 'helsinki', title: 'Rosco', by: 'Mabanua', file: 'rosco.mp3', again: 'rosco-full.mp3', level: 0.44 },   // from 0:46 the first time, then from its beginning
  { section: 'grid',     title: 'Isentropic Flow', by: 'FromSoftware', file: 'isentropic-flow.mp3', level: 0.56 },
  { section: 'torxa',    title: 'Departure Lounge 2', by: 'Ridge Racer', rights: 'Ridge Racer series', file: 'departure-lounge-2.mp3', level: 0.47 },
];

// every section a song plays in
export const sectionsOf = (s) => (s.beat ? [s.section, ...s.beat.on, ...s.beat.off] : [s.section]);
