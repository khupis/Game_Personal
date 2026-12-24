// Candle ciphers: a vault inscription is shifted by the difference between its key and the lights in the room.
// Lighting or losing a candle turns every letter by one, so the wall is solved by hand and by eye, not by sums.

export const INSCRIPTIONS = [
  'THE LAMP NEVER ASKED WHO IT WAS FOR.',
  'DIG DOWN FOR LONG ENOUGH AND IT COUNTS AS TRAVEL.',
  'WE WERE VERY IMPORTANT. ASK ANYONE. ANYONE?',
  'THIS WALL HELD UP A ROOF. NOW IT HOLDS UP A POINT.',
  'A LOCKED DOOR IS ONLY A WALL WITH HOPES.',
  'THE DARK IS NOT EMPTY. IT IS TAKING NOTES.',
  'WE MEASURED THE NIGHT. IT DID NOT RETURN THE FAVOUR.',
  'IF YOU CAN READ THIS, STOP LIGHTING CANDLES.',
  'THE WISEST OF US LIVED IN A POT AND PAID NO RENT.',
  'SILENCE WAS TRIED HERE. IT DID NOT CATCH ON.',
  'WE HID THE TRUTH TO KEEP IT SAFE. THEN WE LOST THE MAP.',
  'YOU WERE ALWAYS GOING TO OPEN THIS. IT WORRIED US.',
  'THE STAIRS ARE THE SAME. YOU ARE NOT. MIND YOUR STEP.',
  'NOTHING IS WRITTEN HERE. YOU CHECKED ANYWAY.',
];

const mod26 = (n) => ((n % 26) + 26) % 26;

/** Turns each letter `shift` places on. Case, spaces and punctuation stay, so word shapes can be recognised. */
export function encode(text, shift) {
  const s = mod26(Math.round(shift));
  return text.replace(/[a-z]/gi, (c) => {
    const base = c <= 'Z' ? 65 : 97;
    return String.fromCharCode(base + ((c.charCodeAt(0) - base + s) % 26));
  });
}

/** What the wall shows. `text` is the plain inscription; it reads true when lights equals key. */
export const decode = (text, lights, key) => encode(text, key - lights);

/** True exactly when decode shows the plain text. */
export const solved = (lights, key) => mod26(key - lights) === 0;
