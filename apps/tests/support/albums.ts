// The albums of the music app the website's home page shows (../routes/home),
// each with its cover's art, a gradient and a shape over it (./home/Cover),
// and the song it plays first.
export type Album = {
  title: string;
  artist: string;
  // The cover's gradient, from its top to its bottom.
  colors: [string, string];
  shape: 'sun' | 'rings' | 'stripes' | 'bars' | 'hills' | 'diamond';
  song: string;
  // How long its song is, as the bar shows it.
  length: string;
};

export const albums: Album[] = [
  {
    title: 'Blue Hours',
    artist: 'Mira Sol',
    colors: ['#9bb4ff', '#3a54c9'],
    shape: 'rings',
    song: 'Streetlights',
    length: '3:41',
  },
  {
    title: 'Paper Boats',
    artist: 'The Lanterns',
    colors: ['#ffc27a', '#d9573c'],
    shape: 'stripes',
    song: 'Harbour Wall',
    length: '4:05',
  },
  {
    title: 'Field Notes',
    artist: 'Odile',
    colors: ['#b5e8a8', '#2f8f6e'],
    shape: 'bars',
    song: 'Morning Tide',
    length: '3:52',
  },
  {
    title: 'Night Bus',
    artist: 'Kofi & June',
    colors: ['#3b2a7a', '#120d2e'],
    shape: 'sun',
    song: 'Last Stop',
    length: '4:18',
  },
  {
    title: 'Salt',
    artist: 'Harbour',
    colors: ['#ffd1d9', '#d6587a'],
    shape: 'hills',
    song: 'Undertow',
    length: '3:27',
  },
  {
    title: 'Low Sun',
    artist: 'Mira Sol',
    colors: ['#ffe08a', '#e8743b'],
    shape: 'sun',
    song: 'Long Shadows',
    length: '5:02',
  },
  {
    title: 'Glasshouse',
    artist: 'Vera Lind',
    colors: ['#a6eee9', '#2b7aa3'],
    shape: 'diamond',
    song: 'Condensation',
    length: '3:36',
  },
  {
    title: 'Static Bloom',
    artist: 'Neon Fields',
    colors: ['#ff8fb1', '#5a1f73'],
    shape: 'rings',
    song: 'Afterglow',
    length: '4:44',
  },
];
