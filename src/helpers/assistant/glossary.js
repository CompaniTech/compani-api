const fs = require('fs');
const path = require('path');

const GLOSSARY_PATH = path.join(__dirname, 'glossary.md');

let glossary;

exports.getGlossary = async () => {
  if (glossary === undefined) glossary = (await fs.promises.readFile(GLOSSARY_PATH, 'utf8')).trim();

  return glossary;
};

exports.GLOSSARY_PATH = GLOSSARY_PATH;
