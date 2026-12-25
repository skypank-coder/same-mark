/** Plain-language help for comparing two answers. No model is used here. */

const STOP = new Set(
  'a an the of to in on at by for from with and or as is are was were be been being it its this that these those which who whom you your i we they he she them their his her our can could will would should may might do does did has have had so than then there here also any some such into about each very just when where what how why if because while during use used using one'.split(' '),
)
const NEGATION = new Set(
  "not no never none nothing neither nor cannot can't cant don't dont doesn't doesnt didn't didnt isn't isnt aren't arent won't wont without unable".split(' '),
)

export interface Token {
  text: string
  /** True when the other answer uses the same word, ignoring common words. */
  shared: boolean
}

const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []

export function stem(word: string): string {
  let w = word.toLowerCase().replace(/'s$|'$/g, '')
  if (w.length > 5) w = w.replace(/(ations?|ings?|ments?|edly|ers?|ies|ed|es|ly)$/, '')
  else if (w.length > 3) w = w.replace(/s$/, '')
  return w.replace(/e$/, '')
}

const SMALL = new Set(['a', 'an', 'the', 'of', 'to', 'in', 'is', 'it'])

/** Every word that could carry meaning in a one to three word answer. */
export const keyWords = (text: string) => words(text).filter((w) => !SMALL.has(w)).map(stem)

export const contentWords = (text: string) => words(text).filter((w) => !STOP.has(w)).map(stem)

export function markShared(text: string, other: string): Token[] {
  const theirs = new Set(contentWords(other))
  return (text.match(/[\p{L}\p{N}']+|[^\p{L}\p{N}']+/gu) ?? []).map((piece) => ({
    text: piece,
    shared: /[\p{L}\p{N}]/u.test(piece) && !STOP.has(piece.toLowerCase()) && theirs.has(stem(piece)),
  }))
}

export type Caution = 'order' | 'negation' | 'numbers' | 'length'

/** Reasons a similar-looking pair might fairly deserve different marks. */
export function cautions(a: string, b: string): Caution[] {
  const found: Caution[] = []
  const wa = words(a)
  const wb = words(b)

  const numbers = (list: string[]) => [...new Set(list.filter((w) => /\d/.test(w)))].sort().join(' ')
  if (numbers(wa) !== numbers(wb)) found.push('numbers')

  if (wa.some((w) => NEGATION.has(w)) !== wb.some((w) => NEGATION.has(w))) found.push('negation')

  const ca = [...new Set(contentWords(a))]
  const cb = [...new Set(contentWords(b))]
  const common = ca.filter((w) => cb.includes(w))
  const overlap = common.length / Math.max(1, Math.min(ca.length, cb.length))
  if (common.length >= 3 && overlap >= 0.8) {
    const places = common.map((w) => cb.indexOf(w))
    let swapped = 0
    let pairs = 0
    for (let i = 0; i < places.length; i++)
      for (let j = i + 1; j < places.length; j++) {
        pairs++
        if (places[i]! > places[j]!) swapped++
      }
    if (swapped / pairs >= 0.3) found.push('order')
  }

  const short = Math.min(wa.length, wb.length)
  const long = Math.max(wa.length, wb.length)
  if (long >= 12 && short / long < 0.45) found.push('length')
  return found
}

export const CAUTION_TEXT: Record<Caution, string> = {
  order: 'They use the same words in a different order. If the order matters here, the marks may be right.',
  negation: 'One of them says "not" or similar and the other does not. Check that they really agree.',
  numbers: 'The numbers in the two answers are different.',
  length: 'One answer is much longer. Check whether it earns marks for the extra detail.',
}
