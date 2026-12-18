const ACCENTS = { a: 'aàâä', c: 'cç', e: 'eéèêë', i: 'iîï', o: 'oôö', u: 'uùûü', y: 'yÿ' };
const SEPARATOR = '(?:^|[^A-Za-z0-9À-ÿŒœ])';
const MIN_LENGTH_TO_TRUNCATE = 5;
const PREFIX_LENGTH = 4;

const normalize = text => text
  .toLowerCase()
  .replace(/œ/g, 'oe')
  .replace(/æ/g, 'ae')
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '');

const searchWords = (text) => {
  const words = normalize(text).split(/[^a-z0-9]+/).filter(Boolean);
  const longerWords = words.filter(word => word.length > 1);

  return longerWords.length > 0 ? longerWords : words;
};

const charPattern = (char) => {
  const accents = ACCENTS[char];
  if (accents) return `[${[...accents].map(c => c + c.toUpperCase()).join('')}]`;

  return char.toUpperCase() === char ? char : `[${char}${char.toUpperCase()}]`;
};

const wordPattern = (word) => {
  const prefix = word.length >= MIN_LENGTH_TO_TRUNCATE ? word.slice(0, PREFIX_LENGTH) : word;
  let pattern = '';
  for (let i = 0; i < prefix.length; i += 1) {
    if (prefix[i] === 'o' && prefix[i + 1] === 'e') {
      pattern += '(?:[oO][eE]|[œŒ])';
      i += 1;
    } else if (prefix[i] === 'a' && prefix[i + 1] === 'e') {
      pattern += '(?:[aA][eE]|[æÆ])';
      i += 1;
    } else {
      pattern += charPattern(prefix[i]);
    }
  }

  return pattern;
};

exports.containsPattern = (text) => {
  const lookaheads = searchWords(text).map(word => `(?=[\\s\\S]*${SEPARATOR}${wordPattern(word)})`);

  return `^${lookaheads.join('')}`;
};
