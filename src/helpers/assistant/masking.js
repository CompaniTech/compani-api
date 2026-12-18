const PATTERNS = [
  ['EMAIL', '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}'],
  ['IBAN', '\\b[A-Z]{2}\\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\\b'],
  ['PHONE', '(?:\\+33|0033|0)\\s?[1-9](?:[\\s.-]?\\d{2}){4}'],
];

const TOKEN_REGEX = /<(?:EMAIL|IBAN|PHONE)_\d+>/g;

exports.containsPersonalData = (value) => {
  const text = typeof value === 'string' ? value : JSON.stringify(value);

  return PATTERNS.some(([, source]) => new RegExp(source).test(text));
};

const mapStrings = (node, fn) => {
  if (typeof node === 'string') return fn(node);
  if (Array.isArray(node)) return node.map(n => mapStrings(n, fn));
  if (node !== null && typeof node === 'object') {
    return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, mapStrings(value, fn)]));
  }

  return node;
};

exports.createMasker = () => {
  const valueToToken = new Map();
  const tokenToValue = new Map();
  const counters = {};

  const tokenFor = (kind, value) => {
    if (!valueToToken.has(value)) {
      counters[kind] = (counters[kind] || 0) + 1;
      const token = `<${kind}_${counters[kind]}>`;
      valueToToken.set(value, token);
      tokenToValue.set(token, value);
    }

    return valueToToken.get(value);
  };

  const mask = text => PATTERNS
    .reduce((acc, [kind, source]) => acc.replace(new RegExp(source, 'g'), value => tokenFor(kind, value)), text);

  const unmaskDeep = node => mapStrings(
    node,
    text => text.replace(TOKEN_REGEX, token => (tokenToValue.has(token) ? tokenToValue.get(token) : token))
  );

  return { mask, unmaskDeep };
};
