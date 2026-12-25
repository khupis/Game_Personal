// Mote: a spark in a jar that learns by being told. A contextual bandit, one value per context and act,
// raised with praise and scolding. It also watches what the player does, for the day it has to manage alone.
import { ITEMS } from '../data/items.js';
import { CREATURES } from '../data/creatures.js';

export const CONTEXTS = ['dark', 'fight', 'digging', 'hurt'];
export const ACTS = ['light', 'bite', 'fetch', 'bait', 'hide'];
export const MOTE_EVERY = 480; // ticks between choices; the caller keeps the clock
const AGES = [15, 40, 150];    // lessons needed for ages 1, 2 and 3
const LEARN = 0.25;

// What a very new mind calls things. Keys are items or creatures.
export const TODDLER_WORDS = {
  candle: 'small sun', charcoal: 'hot crumb', glint: 'shiny no', amber: 'stuck honey', glowpod: 'lamp egg', fiber: 'grass hair',
  tallow: 'candle meat', pine_plank: 'flat tree', shale: 'floor bone', loam: 'soft floor', rime: 'loud water', salt_crystal: 'spicy glass',
  waxcomb: 'more you', blast_jar: 'bye-bye jar', chest: 'box mouth', door: 'wall that changes mind', bed: 'night table', chair: 'knee shelf',
  hookline: 'arm string', ink_vial: 'bottled night', page_scrap: 'thin talking', echo_ear: 'spare ear', gloamsilk: 'moth trousers',
  verdite_ore: 'green ouch', greyiron_ore: 'heavy grey', violane_ore: 'purple hum', solace_ore: 'day rock', pine_pick: 'floor remover',
  thistlehog: 'angry pillow', puffling: 'cross fluff', snuffer: 'blow-out man', gloamwing: 'night napkin', saltback: 'table with legs',
  rimeling: 'rude snow', tuskram: 'door knocker', cinderhound: 'warm bad dog', gnawer: 'dirt fish', dripjaw: 'ceiling tooth',
  echobat: 'ear bird', shalehulk: 'big gravel', reedstalker: 'pretend plant', slagger: 'soup man', nimbling: 'wet sulk',
  thornback: 'grandpa pillow', snuffmother: 'big nobody', index: 'shouting book', kilnheart: 'sad oven',
};
const NAMING = [
  ['{x}!', '{x}! Mine? Mine.', 'Look. {x}.'],
  ['{x}. No. {y}? I liked {x}.', 'Is that {y}? It does not look like {y}. It looks like {x}.'],
  ['{y}. I used to call that {x}. I stand by it.', 'That is {y}. I know things now.'],
  ['{y}. The name has not made it any friendlier.', '{y}. It was {x} once. We were both younger.'],
];
const CALLS = { toward: 'It thinks you will go in.', away: 'It thinks you will back off.', up: 'It thinks you will jump.', stay: 'It thinks you will stand there.', guard: 'It thinks you will roll.' };

// [chance of speaking, lines at age 0, 1, 2, 3]
const LINES = {
  wake: [1, ['Oh. There is a me.', 'Hello. What is hello?'], ['Still me. I checked.'], ['I was switched off. I did not mind. That is the odd part.'], ['Morning. I kept a list of what I would have done.']],
  praise: [0.8, ['Good? Good!', 'Again? Again!'], ['I did the thing. You saw the thing.', 'More of that, then.'], ['Noted. I will do that until it is annoying.'], ['Thank you. I had already decided to be proud.']],
  scold: [0.8, ['No? Oh. No.', 'I am small. It was the jar.'], ['It seemed right from in here.', 'Fine. Unlearning it.'], ['You might have said so before I practised.'], ['Fair. Though I have seen you do it. Twice.']],
  grow: [1, ['I had a thought. It fell out.'], ['I can hold two thoughts. They do not get on.'], ['I know most of the words now. They are mostly furniture.'], ['I can see what the Dark is about to guess. It is not very imaginative.']],
  night: [0.5, ['Who turned it off?', 'Sky broke.'], ['It went dark again. Did we do something?'], ['Night. The Dark keeps better notes when you repeat yourself.'], ['Here it comes. It remembers yesterday. Be somebody else.']],
  dawn: [0.5, ['It came back!'], ['The sky does this every day. Nobody claps.'], ['Morning. It would have come without us. I still like to be there.'], ['Another one. We did not cause it, and we may enjoy it.']],
  hurt: [0.5, ['You are leaking.', 'Put it back in.'], ['That was the outside of you. Keep it outside.'], ['You are shorter than you were. Wax matters. Sit.'], ['You have eaten worse, and also better. Drink something.']],
  boss: [1, ['Too big. Send back.'], ['Is that one thing? All of that?'], ['It is large. Large things must turn around. Watch for that.'], ['It has a picture of you in its head. Do not match it.']],
  misread: [0.6, ['It hit the not-you!'], ['It was sure. It was so sure.'], ['Wrong page. Hit it while it is still turning.'], ['It expected the usual you. So did I, honestly.']],
  idle: [0.35, ['What is behind the dark? More?', 'I counted to one.', 'Do rocks know?'], ['If I copy you, which of us did it?', 'I had a dream. It was a jar.'], ['I think, but I am not sure who is listening to it.', 'You dig a hole and then you own a hole. Interesting.'],
    ['I learned all this from one person. That is either touching or a small sample.', 'I asked what I am for. Nobody could say. It was a relief.']],
  light: [0.3, ['Small sun! I did one.'], ['I put a light there. It looked lonely.'], ['Light. You always forget the left side.'], ['There. Now it has to be honest.']],
  bite: [0.3, ['Teeth! I have one!'], ['I bit it. It was mostly noise.'], ['I went for the ankle. Everything has an ankle.'], ['A small bite, well placed. Your turn.']],
  fetch: [0.3, ['Found! What is it?'], ['I brought you a thing. It was on the floor. So, free.'], ['Yours, I believe. Or somebody\'s.'], ['I tidied. The world did not thank me either.']],
  bait: [0.3, ['Look at me! Oh. No. Do not.'], ['It is chasing me. Was that the idea?'], ['It wants me now. Take your time. Not that much time.'], ['I have its attention. I do not intend to keep it.']],
  hide: [0.3, ['Am jar. Only jar.'], ['I am not scared. I am indoors.'], ['A tactical jar.'], ['I am behind you. That is a compliment and a plan.']],
  finale: [1, ['You sit? I stand. I am small, though.'], ['I will do what you did. Some of it was good.'], ['Sit down. I know where the candles are.'], ['Sit. You matter, but the lamps do not need to know that. I have this.']],
  held: [1, ['Still on! All on!'], ['Nobody went out. I kept looking.'], ['It held. You may stop gripping the bench.'], ['It held without you. I hope that is the best news you have had.']],
};

const zeros = () => Object.fromEntries(CONTEXTS.map((c) => [c, new Array(ACTS.length).fill(0)]));
const top = (list) => ACTS[list.indexOf(Math.max(...list))];

export class Mote {
  constructor() {
    this.q = zeros();
    this.habits = zeros();
    this.lessons = 0;
    this.now = null;      // { ctx, act, told }: the act that praise and scolding refer to
    this.lastLine = null; // not saved; only stops the same line twice running
  }
  get age() { return AGES.filter((n) => this.lessons >= n).length; }
  get epsilon() { return Math.max(0.05, 0.6 * 0.97 ** this.lessons); }

  /** Call every MOTE_EVERY ticks. Often silly when young, almost never when raised. */
  choose(ctx, rand) {
    const q = this.q[ctx], peak = Math.max(...q);
    const pool = rand() < this.epsilon ? ACTS : ACTS.filter((a, i) => q[i] === peak);
    const act = pool[Math.floor(rand() * pool.length)];
    this.now = { ctx, act, told: false };
    return act;
  }
  best(ctx) { return top(this.q[ctx]); }

  /** Feedback on the current act, -1 to 1. Use about 0.2 when the act simply turned out to help. */
  reward(value) {
    if (!this.now) return false;
    const q = this.q[this.now.ctx], i = ACTS.indexOf(this.now.act), r = Math.min(1, Math.max(-1, +value || 0));
    q[i] += LEARN * (r - q[i]);
    return true;
  }
  /** One verdict per act, so tapping the portrait quickly cannot raise it in ten seconds. True if it counted. */
  praise() { return this.verdict(1); }
  scold() { return this.verdict(-1); }
  verdict(value) {
    if (!this.now || this.now.told) return false;
    this.now.told = true;
    this.lessons++;
    return this.reward(value);
  }

  /** Counts something the player did. Old counts are halved now and then, so it copies who they are lately. */
  note(ctx, act) {
    const h = this.habits[ctx], i = ACTS.indexOf(act);
    if (!h || i < 0) return;
    h[i]++;
    if (h.reduce((a, b) => a + b, 0) > 200) for (let k = 0; k < h.length; k++) h[k] /= 2;
  }
  /**
   * What it does when nobody is there to ask. Habits are worth at most half of what it was told, so it copies
   * the player where it was never corrected and ignores them where it was. With rand it varies, without it is the best act.
   */
  plan(ctx, rand) {
    const h = this.habits[ctx], total = h.reduce((a, b) => a + b, 0) + 3;
    const score = this.q[ctx].map((q, i) => q + (0.5 * h[i]) / total);
    if (!rand) return top(score);
    const e = score.map((s) => Math.exp(s * 6));
    let r = rand() * e.reduce((a, b) => a + b, 0);
    for (let i = 0; i < e.length; i++) if ((r -= e[i]) < 0) return ACTS[i];
    return top(score);
  }

  /**
   * A line, or null when it has nothing to say. Events: any key of LINES, 'name:<item or creature key>' when it
   * notices something, and 'read:<response>' during a windup, which only a grown Mote can answer.
   */
  say(event, rand) {
    const [kind, key] = event.split(':'), age = this.age;
    if (kind === 'read') return age >= 3 ? CALLS[key] || null : null;
    let chance = 0.4, lines = NAMING[age], x = '', y = '';
    if (kind === 'name') {
      x = TODDLER_WORDS[key];
      y = (ITEMS[key] || CREATURES[key])?.name.replace(/^The /, 'the ');
      if (!x || !y) return null;
    } else {
      const e = LINES[kind];
      if (!e) return null;
      chance = e[0]; lines = e[1 + age];
    }
    if (rand() >= chance) return null;
    const fresh = lines.length > 1 ? lines.filter((l) => l !== this.lastLine) : lines;
    this.lastLine = fresh[Math.floor(rand() * fresh.length)];
    return this.lastLine.replaceAll('{x}', x).replaceAll('{y}', y).replace(/(^|[.?!] )([a-z])/g, (_, gap, c) => gap + c.toUpperCase());
  }

  toJSON() { return { q: this.q, habits: this.habits, lessons: this.lessons }; }
  static from(json) {
    const m = new Mote();
    for (const part of ['q', 'habits']) for (const c of CONTEXTS) {
      const row = json?.[part]?.[c];
      if (Array.isArray(row) && row.length === ACTS.length && row.every(Number.isFinite)) m[part][c] = [...row];
    }
    m.lessons = Math.max(0, Math.floor(+json?.lessons || 0));
    return m;
  }
}
export const EVENTS = Object.keys(LINES);
