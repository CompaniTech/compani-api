const { CompaniDate } = require('../dates/companiDates');

exports.MONTH_FORMAT = /^\d{4}-(0[1-9]|1[0-2])$/;

exports.monthBounds = (month) => {
  const start = CompaniDate(`${month}-01`).startOf('month');

  return { start: start.toDate(), end: start.add('P1M').toDate() };
};
