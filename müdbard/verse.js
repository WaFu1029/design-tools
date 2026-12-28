// The bard: picks a quatrain that suits the palette. {a} and {b} are the board's two leading colors.
import {lch, nameOf} from './color.js';

const V = {
  empty: ['An empty board, a waiting bard,|no picture and no tune.|Drop something in, it isn’t hard,|and I’ll be singing soon.'],
  one: ['The {a} is standing on its own|with all the room to spare.|It hums the way you hum alone|when nobody is there.'],
  gray: ['There is no color in the place,|just {a} and {b} and time.|It has a plain and honest face|and never had to rhyme.',
    'The {a} sat down beside the {b}|and neither made a sound.|They had an hour, maybe three,|and passed the quiet round.'],
  dim: ['Bring out the {a}, put down the light,|and let the {b} burn low.|This board was made for late at night|and people in the know.',
    'The {a} came in and shut the door,|the {b} sat by the wall.|They’d said it all an hour before|and so said none at all.',
    'There’s {a} in the corner here|and {b} along the beam.|Come close. The edges disappear|like edges in a dream.'],
  pale: ['A little {a}, a little air,|some {b} to hold the line.|They left the middle of it bare,|and bare looks rather fine.',
    'The morning laid its {a} down|with {b} on either side,|then walked the long way out of town|and left the window wide.',
    'So much of this is nearly white,|the {a} is barely said.|One line of {b}, kept in sight,|will hold it by a thread.'],
  loud: ['The {a} was shouting from the stage,|the {b} was shouting back.|You’ll never calm them on the page,|so set the type in black.',
    'Strike up the {a} and don’t be shy,|the {b} can take the drum.|Whoever asks the reason why|can hear it when they come.',
    'Here’s {a} with its collar loose|and {b} on its arm.|They never needed an excuse|to do a little harm.'],
  worn: ['Old {a}, and {b} gone to seed,|and nothing here is new.|It’s weathered down to what you need,|and that will have to do.',
    'The {a} has been out in the rain,|the {b} has been to sea.|They’ll both be going out again|as soon as they’ve had tea.',
    'I knew the {a} years ago,|I knew the {b} too.|They’ve softened some, as colors go,|and so, I think, have you.'],
};

export function sing(pal, turn = 0) {
  let pool = 'empty', a = '', b = '';
  if (pal.length) {
    const tot = pal.reduce((s, c) => s + c.w, 0), avg = f => pal.reduce((s, c) => s + f(lch(c.hex)) * c.w, 0) / tot;
    const L = avg(c => c.L), C = avg(c => c.C), names = [...new Set(pal.map(c => nameOf(c.hex)))];
    [a, b] = names;
    pool = names.length < 2 ? 'one' : C < .02 ? 'gray' : C > .105 ? 'loud' : L < .42 ? 'dim' : L > .8 ? 'pale' : 'worn';
  }
  const set = V[pool];
  return {lines: set[turn % set.length].replaceAll('{a}', a).replaceAll('{b}', b).split('|'), count: set.length};
}
