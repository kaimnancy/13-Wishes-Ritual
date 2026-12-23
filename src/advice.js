export const ADVICE_CATALOGUE = [
  'Notice what you feel relieved not to chase today.',
  'Leave one small thing unfinished on purpose and see how lightly it sits.',
  'Pay attention to the first quiet thought you have before checking your phone.',
  'Do one thing slowly today that you usually rush through.',
  'A wish you forget for a week might be the one growing underneath.',
  'Clear one small surface near where you sit; let the rest wait.',
  'Listen for what you keep explaining away—there is usually a clue inside it.',
  'Give your attention to something that cannot give you a notification back.',
  'If an answer feels forced today, let the question stay open until tomorrow.',
  'Keep one good intention completely to yourself before the night ends.',
  'Notice which version of your day felt effortless, even for five minutes.',
  'You do not have to decide what stays; your only job today is to let one go.',
  'Trade one expectation for curiosity and watch what changes.',
  'Step outside for two minutes without bringing a plan with you.',
  'Write nothing down tonight—just remember one detail worth keeping.',
  'Trust the quiet gaps between things; most shifts happen there.',
  'Notice who you relax around without having to adjust yourself.',
  'Let a minor inconvenience pass without naming it or fixing it right away.',
  'Revisit something you stopped doing before you ever got tired of it.',
  'Do not measure today by how much you crossed off.',
  'Say no to one small thing that only exists out of habit.',
  'Look closely at what already works in your life before asking for more.',
  'Give yourself five quiet minutes after dark with no screen lit.',
  'If something keeps returning to your mind, sit with it instead of solving it.',
  'Let today be ordinary; ordinary days carry most of the real change.',
  'Leave room for an outcome better than the one you pictured.',
]

function hashSeed(str) {
  let h = 2166136261 >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function mulberry32(a) {
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function getDailyAdvice(seedKey, day) {
  const rand = mulberry32(hashSeed(seedKey))
  const deck = [...ADVICE_CATALOGUE]
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  const index = Math.max(0, day) % deck.length
  return deck[index]
}