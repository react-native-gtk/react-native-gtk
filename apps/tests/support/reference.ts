// What the apps the API reference shows have: notes (../routes/reference-stack),
// recipes (../routes/reference-tabs) and albums (../routes/reference-sidebar).

export const referenceNotes = [
  {
    id: 'trip-to-turin',
    title: 'Trip to Turin',
    preview: 'Train on Friday, back on Monday',
    edited: 'Edited Tuesday',
    body: 'Two nights by the river, then a slow morning at the market before the train home.',
    tasks: [
      {title: 'Book the Train', done: true},
      {title: 'Find a Room Near Porta Nuova', done: true},
      {title: 'Pack the Camera', done: false},
    ],
  },
  {
    id: 'groceries',
    title: 'Groceries',
    preview: 'Coffee, oranges, rye bread',
    edited: '',
    body: '',
    tasks: [],
  },
  {
    id: 'garden',
    title: 'Garden',
    preview: 'Plant the basil before it rains',
    edited: '',
    body: '',
    tasks: [],
  },
  {
    id: 'reading',
    title: 'Reading List',
    preview: 'Finish the essay on type',
    edited: '',
    body: '',
    tasks: [],
  },
];

export const recipes = [
  {title: 'Rye Bread', time: '3 h', level: 'Patient', color: '#f3d9b1', ink: '#7a4b12'},
  {title: 'Shakshuka', time: '30 min', level: 'Easy', color: '#f6c6b8', ink: '#8a2d14'},
  {title: 'Lemon Cake', time: '1 h', level: 'Easy', color: '#f7e9a6', ink: '#6b5a00'},
  {title: 'Green Salad', time: '15 min', level: 'Easy', color: '#cfe8c4', ink: '#2f5d1f'},
];

export const albums = [
  {title: 'Blue Hours', artist: 'Mira Sol', color: '#4f6bd8'},
  {title: 'Paper Boats', artist: 'The Lanterns', color: '#e0874a'},
  {title: 'Field Notes', artist: 'Odile', color: '#3f9b7a'},
  {title: 'Night Bus', artist: 'Kofi & June', color: '#8b5bc4'},
  {title: 'Salt', artist: 'Harbour', color: '#d6587a'},
  {title: 'Low Sun', artist: 'Mira Sol', color: '#c9a227'},
];
