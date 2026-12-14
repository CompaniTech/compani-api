const { CompaniDate } = require('../dates/companiDates');

exports.monthBounds = (month) => {
  const start = CompaniDate(`${month}-01`).startOf('month');

  return { start: start.toDate(), end: start.add('P1M').toDate() };
};
