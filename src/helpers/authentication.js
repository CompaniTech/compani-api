const jwt = require('jsonwebtoken');
const Boom = require('@hapi/boom');
const pickBy = require('lodash/pickBy');
const flat = require('flat');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const User = require('../models/User');
const { TOKEN_EXPIRE_DURATION } = require('../models/User');
const IdentityVerification = require('../models/IdentityVerification');
const translate = require('./translate');
const {
  MOBILE,
  EMAIL,
  MAX_REFRESH_SESSIONS,
  REFRESH_SESSION_DURATION,
  REFRESH_TOKEN_REUSE_TOLERANCE,
} = require('./constants');
const EmailHelper = require('./email');
const SmsHelper = require('./sms');
const UtilsHelper = require('./utils');
const { CompaniDate } = require('./dates/companiDates');
const { CompaniDuration } = require('./dates/companiDurations');

const { language } = translate;

exports.encode = payload => jwt
  .sign(payload, process.env.TOKEN_SECRET, { expiresIn: CompaniDuration(TOKEN_EXPIRE_DURATION).asSeconds() });

exports.hashRefreshToken = token => crypto.createHash('sha256').update(token).digest('hex');

// A refresh token is "<session id>.<secret>". The session id allows to find the session of a token which is too old to
// be known anymore. The tokens created before this format have no session id
const getSessionId = refreshToken => (refreshToken.includes('.') ? refreshToken.split('.')[0] : null);

exports.authenticate = async (payload, user) => {
  const { origin } = payload;

  // One session per device. If there are too many sessions, the oldest ones are removed
  const sessionId = uuidv4();
  const refreshToken = `${sessionId}.${uuidv4()}`;
  const now = CompaniDate().toDate();
  await User.updateOne(
    { _id: user._id },
    {
      $unset: { passwordLock: '' },
      $push: {
        refreshSessions: {
          $each: [{ sessionId, tokenHash: exports.hashRefreshToken(refreshToken), createdAt: now, lastUseAt: now }],
          $sort: { lastUseAt: -1 },
          $slice: MAX_REFRESH_SESSIONS,
        },
      },
    },
    { timestamps: false }
  );

  const tokenPayload = { _id: user._id.toHexString() };
  const token = exports.encode(tokenPayload);

  if (origin === MOBILE && !user.firstMobileConnectionDate) {
    await User.updateOne(
      { _id: user._id, firstMobileConnectionDate: { $exists: false } },
      {
        $set: {
          firstMobileConnectionDate: CompaniDate().toISO(),
          firstMobileConnectionMode: payload.mobileConnectionMode,
        },
        $unset: { loginCode: '', loginCodeLock: '' },
      }
    );
  }

  return {
    token,
    tokenExpireDate: CompaniDate().add(TOKEN_EXPIRE_DURATION).toISO(),
    refreshToken,
    user: tokenPayload,
  };
};

// The refresh token is replaced each time it is used. The previous one is still accepted for a short time, because
// the same token can be sent twice at the same time (two tabs for instance). After that time, using an old token
// (the previous one or an older one) means that it has been copied: the session of this token is removed
exports.refreshToken = async (refreshToken) => {
  const tokenHash = exports.hashRefreshToken(refreshToken);
  const now = CompaniDate();
  const sessionId = getSessionId(refreshToken) || uuidv4();
  const newRefreshToken = `${sessionId}.${uuidv4()}`;

  // check if sent refresh_token is known and update it
  const user = await User
    .findOneAndUpdate(
      {
        refreshSessions: {
          $elemMatch: { tokenHash, lastUseAt: { $gt: now.subtract(REFRESH_SESSION_DURATION).toDate() } },
        },
      },
      {
        $set: {
          'refreshSessions.$.sessionId': sessionId,
          'refreshSessions.$.tokenHash': exports.hashRefreshToken(newRefreshToken),
          'refreshSessions.$.previousTokenHash': tokenHash,
          'refreshSessions.$.lastUseAt': now.toDate(),
        },
      },
      { projection: { _id: 1 }, timestamps: false }
    )
    .lean();

  // return new token and refresh_token to user
  if (user) return exports.formatRefreshResponse(user._id, newRefreshToken);

  // if user as previous refresh_token
  const userWithPreviousToken = await User
    .findOne({ 'refreshSessions.previousTokenHash': tokenHash }, { 'refreshSessions.$': 1 })
    .lean();

  if (userWithPreviousToken) {
    // return new token to user if previous refresh_token is obsolete for less than 30 seconds
    const [session] = userWithPreviousToken.refreshSessions;
    if (now.isBefore(CompaniDate(session.lastUseAt).add(REFRESH_TOKEN_REUSE_TOLERANCE))) {
      return exports.formatRefreshResponse(userWithPreviousToken._id);
    }

    await User.updateOne(
      { _id: userWithPreviousToken._id },
      { $pull: { refreshSessions: { previousTokenHash: tokenHash } } },
      { timestamps: false }
    );
    throw Boom.unauthorized();
  }

  // the token is unknown, but if it has the id of a session, it is an old token of this session: remove the session
  const unknownTokenSessionId = getSessionId(refreshToken);
  if (unknownTokenSessionId) {
    await User.updateOne(
      { 'refreshSessions.sessionId': unknownTokenSessionId },
      { $pull: { refreshSessions: { sessionId: unknownTokenSessionId } } },
      { timestamps: false }
    );
  }

  throw Boom.unauthorized();
};

exports.formatRefreshResponse = (userId, refreshToken) => {
  const tokenPayload = { _id: userId.toHexString() };

  return {
    token: exports.encode(tokenPayload),
    tokenExpireDate: CompaniDate().add(TOKEN_EXPIRE_DURATION).toISO(),
    ...(refreshToken && { refreshToken }),
    user: tokenPayload,
  };
};

exports.logout = async (refreshToken) => {
  if (!refreshToken) return;

  const sessionId = getSessionId(refreshToken);
  const tokenHash = exports.hashRefreshToken(refreshToken);
  const matchingSession = { $or: [...(sessionId ? [{ sessionId }] : []), { tokenHash }] };
  await User.updateOne(
    { refreshSessions: { $elemMatch: matchingSession } },
    { $pull: { refreshSessions: matchingSession } },
    { timestamps: false }
  );
};

// The session of the device which changes the password is kept (if its refresh token is given), the other ones
// are removed. Without refresh token (password reset for instance), all the sessions are removed
exports.updatePassword = async (userId, userPayload, refreshToken) => {
  const update = { $set: flat(userPayload), $unset: { passwordToken: '', passwordLock: '' } };
  if (refreshToken) {
    update.$pull = { refreshSessions: { tokenHash: { $ne: exports.hashRefreshToken(refreshToken) } } };
  } else update.$set.refreshSessions = [];

  return User.findOneAndUpdate({ _id: userId }, update, { new: true }).lean();
};

exports.sendToken = async (user) => {
  const payload = pickBy({ _id: user._id, email: user.local.email });

  if (user.loginCodeLock) {
    await User.updateOne({ _id: user._id }, { $unset: { loginCodeLock: '' } }, { timestamps: false });
  }

  return { token: exports.encode(payload), user: payload };
};

exports.createPasswordToken = async email => exports.generatePasswordToken(email, 24 * 3600 * 1000); // 1 day

exports.forgotPassword = async (payload) => {
  const { email, origin, type } = payload;
  if (origin === MOBILE) {
    const code = UtilsHelper.generateVerificationCode();
    const verification = await IdentityVerification.findOne({ email }, { updatedAt: 1 }).lean();
    if (verification) {
      const isOlderThanOneHour = CompaniDate().isAfter(CompaniDate(verification.updatedAt).add('PT1H'));
      await IdentityVerification.updateOne(
        { _id: verification._id },
        { $set: { code, ...(isOlderThanOneHour && { attempts: 0 }) } }
      );
    } else await IdentityVerification.create({ email, code });

    if (type === EMAIL) return EmailHelper.sendVerificationCodeEmail(email, code);

    const user = await User.findOne({ 'local.email': email }, { contact: 1 }).lean();

    return SmsHelper.sendVerificationCodeSms(user.contact, code);
  }

  const passwordToken = await exports.generatePasswordToken(email, 3600000);

  return EmailHelper.forgotPasswordEmail(email, passwordToken);
};

exports.generatePasswordToken = async (email, time) => {
  const payload = { passwordToken: { token: uuidv4(), expiresIn: Date.now() + time } };
  const user = await User.findOneAndUpdate({ 'local.email': email }, { $set: payload }, { new: true }).lean();
  if (!user) throw Boom.notFound(translate[language].userNotFound);

  return payload.passwordToken;
};
