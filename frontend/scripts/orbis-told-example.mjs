/** A made-up slide that is told, as an author writes it: for the pictures (`orbis-told-look.mjs`) and the check (`app-orbis-told-check.mjs`). */
export const FALLING = {
  name: 'falling',
  picture: { board: {
    name: 'A stone and a feather fall', form: 'ways',
    items: [
      { id: 'drop', place: 'situation', text: 'both fall from the same height' },
      { id: 'air', place: 'way', text: 'with air' },
      { id: 'first', place: 'now/air', text: 'the stone is down first' },
      { id: 'guess', place: 'later/air', text: 'heavy things fall faster?' },
      { id: 'vacuum', place: 'way', text: 'without air' },
      { id: 'both', place: 'now/vacuum', text: 'both arrive at the same moment' }
    ]
  } },
  says: [
    { text: 'We let a stone and a feather fall, from the same height.', show: ['drop'] },
    { text: 'In the room the stone is down first.', show: ['air', 'first'] },
    { text: 'So do heavy things fall faster?', show: ['guess'] },
    { text: 'To find out, we take away the air.', show: ['vacuum'], back: ['guess'] },
    { text: 'Now both arrive at the same moment.', show: ['both'], hide: ['guess'] },
    { text: 'It was only the air that held the feather back.', highlight: ['air'] },
    { text: 'Without air, everything falls equally fast.', highlight: ['both'], above: true }
  ]
};
