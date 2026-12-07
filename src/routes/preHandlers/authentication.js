const Boom = require('@hapi/boom');
const bcrypt = require('bcryptjs');
const flat = require('flat');
const get = require('lodash/get');
const User = require('../../models/User');
const IdentityVerification = require('../../models/IdentityVerification');
const {
  MOBILE,
  PHONE,
  MAX_VERIFICATION_ATTEMPTS,
  LOGIN_CODE_LOCK_DELAYS,
  MAX_PASSWORD_ATTEMPTS,
  PASSWORD_LOCK_DELAYS,
  MAX_PASSWORD_BYTES,
} = require('../../helpers/constants');
const UtilsHelper = require('../../helpers/utils');
const translate = require('../../helpers/translate');
const UserCompany = require('../../models/UserCompany');
const { CompaniDate } = require('../../helpers/dates/companiDates');

const { language } = translate;

// The lock gets longer each time. The previous lock count is kept only if the last lock ended less than 48 h ago,
// otherwise we start again with the shortest delay. After the last delay, every lock lasts as long as the last one.
// The lock is replaced as a whole when it is saved: attempts is dropped, so the user has new attempts when it ends
const getNextLock = (lock, delays) => {
  const now = CompaniDate();
  const hasRecentLock = lock && lock.lockedUntil && now.isBefore(CompaniDate(lock.lockedUntil).add('PT48H'));
  const count = Math.min((hasRecentLock ? lock.count : 0) + 1, delays.length);

  return { count, lockedUntil: now.add(delays[count - 1]).toDate() };
};

// An attempt is counted only if the user is not locked and has not reached the limit.
// It is atomic, so parallel requests can't exceed the limit
const incrementAttempts = (filter, lockField, maxAttempts, projection) => User
  .findOneAndUpdate(
    {
      ...filter,
      [`${lockField}.attempts`]: { $not: { $gte: maxAttempts } },
      [`${lockField}.lockedUntil`]: { $not: { $gt: CompaniDate().toDate() } },
    },
    { $inc: { [`${lockField}.attempts`]: 1 } },
    { new: true, timestamps: false, projection }
  )
  .lean();

// Lock the user after too many wrong codes (5 min, 15 min, 1 h, then 24 h)
// and generate a new loginCode, so that the code which was being guessed is not valid anymore
const lockLoginCode = async user => User.updateOne(
  { _id: user._id },
  {
    $set: {
      loginCode: UtilsHelper.generateVerificationCode(),
      loginCodeLock: getNextLock(user.loginCodeLock, LOGIN_CODE_LOCK_DELAYS),
    },
  },
  { timestamps: false }
);

// Lock the user after too many wrong passwords (1 min, 5 min, 15 min, then 1 h)
const lockPassword = async user => User.updateOne(
  { _id: user._id },
  { $set: { passwordLock: getNextLock(user.passwordLock, PASSWORD_LOCK_DELAYS) } },
  { timestamps: false }
);

// An attempt is counted before the password is checked, so that parallel requests can't exceed the limit.
// The lock is removed in the helper if the password is right. The attempt that reaches the limit is still checked.
exports.authorizeAuthenticate = async (req) => {
  const { email, password } = req.payload;

  const user = await incrementAttempts(
    { 'local.email': email.toLowerCase() },
    'passwordLock',
    MAX_PASSWORD_ATTEMPTS,
    { passwordLock: 1, local: 1, refreshToken: 1 }
  );

  if (!user) {
    // No attempt could be counted: the user is locked, or does not exist
    const userExists = await User.countDocuments({ 'local.email': email.toLowerCase() });
    if (userExists) throw Boom.tooManyRequests(translate[language].tooManyAttempts);

    // the password is compared anyway, so that the response time doesn't tell if the email is known
    await bcrypt.compare(password, '');
    throw Boom.unauthorized();
  }

  if (user.passwordLock.attempts >= MAX_PASSWORD_ATTEMPTS) await lockPassword(user);

  const correctPassword = get(user, 'local.password') || '';
  const isCorrect = await bcrypt.compare(password, correctPassword);
  if (!user.refreshToken || !correctPassword || !isCorrect) throw Boom.unauthorized();

  return user;
};

// bcrypt only uses the first 72 bytes, and a character can be more than one byte: the length is checked here (and not
// with Joi) so that the message is sent to the user
exports.checkPasswordLength = async (req) => {
  const password = get(req, 'payload.local.password');
  if (password && Buffer.byteLength(password) > MAX_PASSWORD_BYTES) {
    throw Boom.badData(translate[language].passwordTooLong);
  }

  return null;
};

exports.checkPasswordToken = async (req) => {
  const { query, params } = req;
  if (query.email) {
    const verification = await IdentityVerification
      .findOneAndUpdate(
        { email: query.email, attempts: { $not: { $gte: MAX_VERIFICATION_ATTEMPTS } } },
        { $inc: { attempts: 1 } },
        { new: true, timestamps: false }
      )
      .lean();
    if (!verification) {
      const hasExhaustedAttempts = await IdentityVerification
        .countDocuments({ email: query.email, attempts: { $gte: MAX_VERIFICATION_ATTEMPTS } });
      if (hasExhaustedAttempts) throw Boom.tooManyRequests(translate[language].tooManyAttempts);

      throw Boom.notFound();
    }
    if (verification.code !== params.token) throw Boom.notFound();

    const isExpired = CompaniDate().isAfter(CompaniDate(verification.updatedAt).add('PT1H'));
    if (isExpired) throw Boom.unauthorized();

    const user = await User.findOne({ 'local.email': query.email }).select('local.email').lean();
    if (!user) throw Boom.notFound(translate[language].userNotFound);

    await IdentityVerification.deleteOne({ _id: verification._id });

    return user;
  }

  if (query.firstname) {
    // Users are identified by name and company only: homonyms of a same company are possible
    const matchingUsers = await User
      .find(
        { 'identity.firstname': query.firstname, 'identity.lastname': query.lastname, loginCode: { $exists: true } },
        { _id: 1, loginCode: 1, loginCodeLock: 1 }
      )
      .collation({ locale: 'fr', strength: 1, alternate: 'shifted' })
      .lean();
    const userCompanies = await UserCompany
      .find({ user: { $in: matchingUsers.map(u => u._id) }, company: query.company }, { user: 1 })
      .lean();
    const companyUsers = matchingUsers
      .filter(u => userCompanies.some(uc => UtilsHelper.areObjectIdsEquals(uc.user, u._id)));

    // Right code: the user is returned only if he is not locked (checked in db, so it is safe with parallel requests).
    // No attempt is counted for a right code.
    const matchingCodeUser = companyUsers.find(u => u.loginCode === params.token);
    if (matchingCodeUser) {
      const user = await User
        .findOne(
          {
            _id: matchingCodeUser._id,
            loginCode: params.token,
            'loginCodeLock.attempts': { $not: { $gte: MAX_VERIFICATION_ATTEMPTS } },
            'loginCodeLock.lockedUntil': { $not: { $gt: CompaniDate().toDate() } },
          },
          { 'local.email': 1, loginCode: 1, loginCodeLock: 1 }
        )
        .lean();
      if (user) return user;
    }

    // Wrong code: count an attempt for every candidate, even homonyms, because we can't know who is targeted.
    // The filter excludes locked users, so attemptedUsers only contains users that were not locked.
    const usersWithUpdatedAttempts = (
      await Promise.all(
        companyUsers
          .map(u => incrementAttempts(
            { _id: u._id },
            'loginCodeLock',
            MAX_VERIFICATION_ATTEMPTS,
            { 'local.email': 1, loginCode: 1, loginCodeLock: 1 }
          )))
    ).filter(Boolean);

    // Users who just reached the max attempts are locked and get a new login code
    const usersToLock = usersWithUpdatedAttempts.filter(u => u.loginCodeLock.attempts >= MAX_VERIFICATION_ATTEMPTS);
    await Promise.all(usersToLock.map(lockLoginCode));
    // No attempt could be counted for any candidate: they are all locked, answer 429 and not 404,
    // so that the user knows that his code is not the problem
    const areAllUsersLocked = companyUsers.length && !usersWithUpdatedAttempts.length;
    if (usersToLock.length || areAllUsersLocked) {
      throw Boom.tooManyRequests(translate[language].tooManyAttempts);
    }

    throw Boom.notFound(translate[language].userNotFound);
  }

  const filter = { passwordToken: { token: params.token, expiresIn: { $gt: Date.now() } } };
  const user = await User.findOne(flat(filter, { maxDepth: 2 })).select('local').lean();
  if (!user) throw Boom.notFound(translate[language].userNotFound);

  return user;
};

// a new code can't be asked while the last one has been tried too many times in the last hour
exports.authorizeForgotPassword = async (req) => {
  const { email, origin, type } = req.payload;
  if (origin !== MOBILE) return null;

  const user = await User.findOne({ 'local.email': email }, { contact: 1 }).lean();
  if (!user) throw Boom.notFound(translate[language].userNotFound);
  if (type === PHONE && !get(user, 'contact.phone')) throw Boom.conflict();

  const verification = await IdentityVerification.findOne({ email }).lean();
  if (verification && verification.attempts >= MAX_VERIFICATION_ATTEMPTS) {
    const isRecent = !CompaniDate().isAfter(CompaniDate(verification.updatedAt).add('PT1H'));
    if (isRecent) throw Boom.tooManyRequests(translate[language].tooManyAttempts);
  }

  return null;
};

exports.authorizeRefreshToken = async (req) => {
  const refreshToken = get(req, 'payload.refreshToken') || get(req, `state.${process.env.REFRESH_TOKEN}`);
  if (!refreshToken) return Boom.unauthorized();

  const user = await User.countDocuments({ refreshToken });
  if (!user) return Boom.unauthorized();

  return null;
};
