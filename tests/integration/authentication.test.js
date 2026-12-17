const { expect } = require('expect');
const sinon = require('sinon');
const app = require('../../server');
const User = require('../../src/models/User');
const IdentityVerification = require('../../src/models/IdentityVerification');
const { usersSeedList, refreshTokens, sessionIds, populateDB } = require('./seed/usersSeed');
const { getToken, getTokenByCredentials } = require('./helpers/authentication');
const { noRoleNoCompany } = require('../seed/authUsersSeed');
const AuthenticationHelper = require('../../src/helpers/authentication');
const EmailHelper = require('../../src/helpers/email');
const SmsHelper = require('../../src/helpers/sms');
const { MOBILE, EMAIL, PHONE, AUTHENTICATION } = require('../../src/helpers/constants');
const UtilsMock = require('../utilsMock');
const UtilsHelper = require('../../src/helpers/utils');
const { authCompany, otherCompany } = require('../seed/authCompaniesSeed');

describe('NODE ENV', () => {
  it('should be \'test\'', () => {
    expect(process.env.NODE_ENV).toBe('test');
  });
});

describe('AUTHENTICATION ROUTES - POST /users/authenticate', () => {
  beforeEach(populateDB);
  afterEach(UtilsMock.unmockCurrentDate);

  it('should authenticate a user', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/users/authenticate',
      payload: { email: 'carolyn@alenvi.io', password: '123456!eR', origin: 'webapp' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.result.data).toBeDefined();
    expect(await User.countDocuments({ 'local.email': 'carolyn@alenvi.io', passwordLock: { $exists: true } })).toBe(0);

    const user = await User.findOne({ 'local.email': 'carolyn@alenvi.io' }, { refreshSessions: 1 }).lean();
    expect(user.refreshSessions.map(session => session.tokenHash))
      .toEqual([AuthenticationHelper.hashRefreshToken(response.result.data.refreshToken)]);
  });

  it('should authenticate a user and set firstMobileConnection info', async () => {
    UtilsMock.mockCurrentDate('2020-12-08T13:45:25.437Z');
    const payload = {
      email: 'norole.nocompany@userseed.fr',
      password: 'fdsf5P56D',
      origin: 'mobile',
      mobileConnectionMode: AUTHENTICATION,
    };

    const response = await app.inject({
      method: 'POST',
      url: '/users/authenticate',
      payload,
    });

    expect(response.statusCode).toBe(200);
    const user = await User.findOne({ _id: response.result.data.user._id }).lean();
    expect(user.firstMobileConnectionDate).toEqual(new Date('2020-12-08T13:45:25.437Z'));
    expect(user.firstMobileConnectionMode).toEqual(AUTHENTICATION);
    UtilsMock.unmockCurrentDate();
  });

  it('should not authenticate a user if missing password', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/users/authenticate',
      payload: { email: 'black@alenvi.io' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('should not authenticate a user if origin is Mobile and firstMobileConnectionMode is missing', async () => {
    const payload = { email: 'norole.nocompany@userseed.fr', password: 'fdsf5P56D', origin: 'mobile' };

    const res = await app.inject({
      method: 'POST',
      url: '/users/authenticate',
      payload,
    });
    expect(res.statusCode).toBe(400);
  });

  it('should not authenticate a user if user does not exist', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/users/authenticate',
      payload: { email: 'test@alenvi.io', password: '123456!eR' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('should not authenticate a user if wrong password', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/users/authenticate',
      payload: { email: 'black@alenvi.io', password: '7890' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('should lock user for a longer time if password is wrong and user has already 4 attempts', async () => {
    UtilsMock.mockCurrentDate('2021-01-25T10:06:00.000Z');

    const response = await app.inject({
      method: 'POST',
      url: '/users/authenticate',
      payload: { email: 'carolyn@alenvi.io', password: '7890' },
    });

    expect(response.statusCode).toBe(401);

    const user = await User.findOne({ 'local.email': 'carolyn@alenvi.io' }, { passwordLock: 1 }).lean();
    expect(user.passwordLock.count).toBe(2);
    expect(user.passwordLock.lockedUntil).toEqual(new Date('2021-01-25T10:11:00.000Z'));
    expect(user.passwordLock.attempts).toBeUndefined();
  });

  it('should return 429 if password is right but user is locked', async () => {
    UtilsMock.mockCurrentDate('2021-01-25T10:04:00.000Z');

    const response = await app.inject({
      method: 'POST',
      url: '/users/authenticate',
      payload: { email: 'carolyn@alenvi.io', password: '123456!eR' },
    });

    expect(response.statusCode).toBe(429);
  });
});

describe('AUTHENTICATION ROUTES - PUT /users/:id/password', () => {
  let authToken;
  const updatePayload = { local: { password: '123456!eR' } };

  describe('It\'s me', () => {
    beforeEach(populateDB);
    beforeEach(async () => {
      authToken = await getTokenByCredentials(noRoleNoCompany.local);
    });

    it('should update user password if it is me', async () => {
      const response = await app.inject({
        method: 'PUT',
        url: `/users/${noRoleNoCompany._id}/password`,
        payload: updatePayload,
        headers: { 'x-access-token': authToken },
      });
      expect(response.statusCode).toBe(200);

      const user = await User.findOne({ _id: noRoleNoCompany._id }, { refreshSessions: 1 }).lean();
      expect(user.refreshSessions).toEqual([]);
    });

    it('should update user password and keep the session of the device (mobile)', async () => {
      const userId = usersSeedList[2]._id;
      const response = await app.inject({
        method: 'PUT',
        url: `/users/${userId}/password`,
        payload: { ...updatePayload, refreshToken: refreshTokens.current },
        headers: { 'x-access-token': AuthenticationHelper.encode({ _id: userId.toHexString() }) },
      });
      expect(response.statusCode).toBe(200);

      const user = await User.findOne({ _id: userId }, { refreshSessions: 1 }).lean();
      expect(user.refreshSessions.map(session => session.sessionId)).toEqual([sessionIds.current]);
    });

    it('should update user password and keep the session of the device (webapp)', async () => {
      const userId = usersSeedList[2]._id;
      const response = await app.inject({
        method: 'PUT',
        url: `/users/${userId}/password`,
        payload: updatePayload,
        headers: {
          'x-access-token': AuthenticationHelper.encode({ _id: userId.toHexString() }),
          Cookie: `${process.env.REFRESH_TOKEN}=${refreshTokens.current}`,
        },
      });
      expect(response.statusCode).toBe(200);

      const user = await User.findOne({ _id: userId }, { refreshSessions: 1 }).lean();
      expect(user.refreshSessions.map(session => session.sessionId)).toEqual([sessionIds.current]);
    });

    it('should return a 400 error if password too short', async () => {
      const response = await app.inject({
        method: 'PUT',
        url: `/users/${noRoleNoCompany._id}/password`,
        payload: { local: { password: '1234567' } },
        headers: { 'x-access-token': authToken },
      });
      expect(response.statusCode).toBe(400);
    });

    it('should return a 400 error if password too long', async () => {
      const response = await app.inject({
        method: 'PUT',
        url: `/users/${noRoleNoCompany._id}/password`,
        payload: { local: { password: 'é'.repeat(37) } },
        headers: { 'x-access-token': authToken },
      });
      expect(response.statusCode).toBe(400);
    });
  });

  describe('Other roles', () => {
    beforeEach(populateDB);

    const roles = [
      { name: 'helper', expectedCode: 403 },
      { name: 'planning_referent', expectedCode: 403 },
      { name: 'client_admin', expectedCode: 403 },
      { name: 'vendor_admin', expectedCode: 403 },
    ];

    roles.forEach((role) => {
      it(`should return ${role.expectedCode} as user is ${role.name}`, async () => {
        authToken = await getToken(role.name);

        const response = await app.inject({
          method: 'PUT',
          url: `/users/${usersSeedList[0]._id}/password`,
          payload: updatePayload,
          headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
        });

        expect(response.statusCode).toBe(role.expectedCode);
      });
    });
  });
});

describe('AUTHENTICATION ROUTES - POST /users/refreshToken', () => {
  beforeEach(populateDB);
  afterEach(UtilsMock.unmockCurrentDate);

  it('[WEBAPP] should return refresh token', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/users/refreshToken',
      headers: { Cookie: `${process.env.REFRESH_TOKEN}=${refreshTokens.valid}` },
    });

    expect(res.statusCode).toBe(200);
    expect(res.result.data).toBeDefined();
  });

  it('[MOBILE] should return refresh token', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/users/refreshToken',
      payload: { refreshToken: refreshTokens.valid },
    });

    expect(res.statusCode).toBe(200);
    expect(res.result.data.refreshToken).toEqual(expect.any(String));
    expect(res.result.data.refreshToken).not.toEqual(refreshTokens.valid);
    expect(res.result.data.refreshToken.startsWith(`${sessionIds.valid}.`)).toBe(true);
  });

  it('should return a new token but no new refresh token if the previous refresh token is used again quickly',
    async () => {
      UtilsMock.mockCurrentDate('2021-01-25T10:00:10.000Z');

      const res = await app.inject({
        method: 'POST',
        url: '/users/refreshToken',
        payload: { refreshToken: refreshTokens.previous },
      });

      expect(res.statusCode).toBe(200);
      expect(res.result.data.token).toEqual(expect.any(String));
      expect(res.result.data.refreshToken).toBeUndefined();
    });

  it('should return a 401 error and remove the session if the previous refresh token is used again later',
    async () => {
      UtilsMock.mockCurrentDate('2021-01-25T10:01:00.000Z');

      const res = await app.inject({
        method: 'POST',
        url: '/users/refreshToken',
        payload: { refreshToken: refreshTokens.previous },
      });

      expect(res.statusCode).toBe(401);

      const user = await User.findOne({ _id: usersSeedList[2]._id }, { refreshSessions: 1 }).lean();
      expect(user.refreshSessions.map(session => session.sessionId)).toEqual([sessionIds.otherDevice]);
    });

  it('should return a 401 error and remove the session if a refresh token older than the previous one is used',
    async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/users/refreshToken',
        payload: { refreshToken: refreshTokens.twoGenerationsOld },
      });

      expect(res.statusCode).toBe(401);

      const user = await User.findOne({ _id: usersSeedList[2]._id }, { refreshSessions: 1 }).lean();
      expect(user.refreshSessions.map(session => session.sessionId)).toEqual([sessionIds.otherDevice]);
    });

  it('should return a 401 error if the refresh token has not been used for too long', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/users/refreshToken',
      payload: { refreshToken: refreshTokens.expired },
    });

    expect(res.statusCode).toBe(401);
  });

  it('[WEBAPP] should return a 401 error when refresh token isn\'t good', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/users/refreshToken',
      headers: { Cookie: `${process.env.REFRESH_TOKEN}=false-refresh-token` },
    });

    expect(res.statusCode).toBe(401);
  });

  it('[MOBILE] should return a 401 error when refresh token isn\'t good', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/users/refreshToken',
      payload: { refreshToken: 'false-refresh-token' },
    });

    expect(res.statusCode).toBe(401);
  });

  it('[WEBAPP] should return a 401 error when refresh is missing', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/users/refreshToken',
      headers: { Cookie: `${process.env.REFRESH_TOKEN}=` },
    });

    expect(res.statusCode).toBe(401);
  });

  it('[MOBILE] should return a 401 error when refresh is missing', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/users/refreshToken',
      payload: { refreshToken: null },
    });

    expect(res.statusCode).toBe(401);
  });
});

describe('AUTHENTICATION ROUTES - POST /users/logout', () => {
  beforeEach(populateDB);

  it('should remove the session of the refresh token', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/users/logout',
      headers: { Cookie: `${process.env.REFRESH_TOKEN}=${refreshTokens.valid}` },
    });

    expect(res.statusCode).toBe(200);

    const user = await User.findOne({ _id: usersSeedList[1]._id }, { refreshSessions: 1 }).lean();
    expect(user.refreshSessions).toEqual([]);
  });

  it('should remove the session even if the refresh token is two generations old', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/users/logout',
      headers: { Cookie: `${process.env.REFRESH_TOKEN}=${refreshTokens.twoGenerationsOld}` },
    });

    expect(res.statusCode).toBe(200);

    const user = await User.findOne({ _id: usersSeedList[2]._id }, { refreshSessions: 1 }).lean();
    expect(user.refreshSessions.map(s => s.sessionId)).toEqual([sessionIds.otherDevice]);
  });
});

describe('AUTHENTICATION ROUTES - GET /users/passwordtoken/:token', () => {
  beforeEach(populateDB);
  let fakeDate;
  let generateVerificationCode;
  beforeEach(() => {
    fakeDate = sinon.stub(Date, 'now').returns(new Date().getTime());
    generateVerificationCode = sinon.stub(UtilsHelper, 'generateVerificationCode').returns('5678');
  });
  afterEach(() => {
    fakeDate.restore();
    generateVerificationCode.restore();
  });

  const now = new Date('2021-01-25T10:00:00.000Z').getTime();

  it('should return a new access token after checking reset password token', async () => {
    fakeDate.returns(new Date('2020-01-20'));

    const response = await app.inject({
      method: 'GET',
      url: `/users/passwordtoken/${usersSeedList[3].passwordToken.token}`,
    });

    expect(response.statusCode).toBe(200);
    expect(response.result.data.token).toEqual(expect.any(String));
  });

  it('should return a new access token after checking verification code from mobile', async () => {
    const token = '3310';
    const { email } = usersSeedList[3].local;
    fakeDate.returns(new Date('2021-01-25T10:08:32.582Z'));

    const response = await app.inject({
      method: 'GET',
      url: `/users/passwordtoken/${token}?email=${email}`,
    });

    expect(response.statusCode).toBe(200);
    expect(response.result.data.token).toEqual(expect.any(String));
    expect(await IdentityVerification.countDocuments({ email })).toBe(0);
  });

  it('should return a 404 error if verification code is wrong', async () => {
    const token = '3311';
    const { email } = usersSeedList[3].local;
    fakeDate.returns(new Date('2021-01-25T10:08:32.582Z'));

    const response = await app.inject({
      method: 'GET',
      url: `/users/passwordtoken/${token}?email=${email}`,
    });

    expect(response.statusCode).toBe(404);
  });

  it('should return a 429 error if verification code was wrong 3 times', async () => {
    const { email } = usersSeedList[3].local;
    fakeDate.returns(new Date('2021-01-25T10:08:32.582Z'));

    for (const token of ['3311', '3312', '3313']) {
      await app.inject({ method: 'GET', url: `/users/passwordtoken/${token}?email=${email}` });
    }

    const responseWithGoodCode = await app.inject({ method: 'GET', url: `/users/passwordtoken/3310?email=${email}` });

    expect(responseWithGoodCode.statusCode).toBe(429);
    expect(responseWithGoodCode.result.message).toBe('Trop de tentatives. Réessayez plus tard.');
  });

  it('should return a 404 error if token is not valid', async () => {
    const token = '1234567890';
    const { email } = usersSeedList[3].local;
    fakeDate.returns(new Date('2021-01-25T10:08:32.582Z'));

    const response = await app.inject({
      method: 'GET',
      url: `/users/passwordtoken/${token}?email=${email}`,
    });

    expect(response.statusCode).toBe(404);
  });

  it('should return 401 if code is too old', async () => {
    const token = '3310';
    const { email } = usersSeedList[3].local;
    fakeDate.returns(new Date('2021-01-26T10:08:32.582Z'));

    const response = await app.inject({
      method: 'GET',
      url: `/users/passwordtoken/${token}?email=${email}`,
    });

    expect(response.statusCode).toBe(401);
  });

  it('should return 200 if user exists in bdd', async () => {
    // spaces and diacritics are important to test .collation({ locale: 'fr', strength: 1, alternate: 'shifted' });
    const firstname = 'Hélper1    ';
    const company = authCompany._id;
    const { loginCode: token, identity: { lastname } } = usersSeedList[3];

    const response = await app.inject({
      method: 'GET',
      url: `/users/passwordtoken/${token}?firstname=${firstname}&lastname=${lastname}&company=${company}`,
    });

    expect(response.statusCode).toBe(200);
  });

  it('should return 200 and remove lock if token is correct and lock is over', async () => {
    const company = authCompany._id;
    const { _id, loginCode: token, loginCodeLock, identity: { lastname, firstname } } = usersSeedList[1];
    fakeDate.returns(new Date(loginCodeLock.lockedUntil).getTime() + 60 * 1000);

    const response = await app.inject({
      method: 'GET',
      url: `/users/passwordtoken/${token}?firstname=${firstname}&lastname=${lastname}&company=${company}`,
    });

    expect(response.statusCode).toBe(200);
    expect(await User.countDocuments({ _id, loginCodeLock: { $exists: false } })).toBe(1);
  });

  it('should return 400 if both email and firstname are in query', async () => {
    const company = authCompany._id;
    const { loginCode: token, local: { email }, identity: { firstname, lastname } } = usersSeedList[3];

    const response = await app.inject({
      method: 'GET',
      url: `/users/passwordtoken/${token}?email=${email}&firstname=${firstname}&lastname=${lastname}`
      + `&company=${company}`,
    });

    expect(response.statusCode).toBe(400);
  });

  it('should return 400 if lastname is missing in query', async () => {
    const company = authCompany._id;
    const { loginCode: token, identity: { firstname } } = usersSeedList[3];

    const response = await app.inject({
      method: 'GET',
      url: `/users/passwordtoken/${token}?firstname=${firstname}&company=${company}`,
    });

    expect(response.statusCode).toBe(400);
  });

  it('should return 400 if company is missing in query', async () => {
    const { loginCode: token, identity: { firstname, lastname } } = usersSeedList[3];

    const response = await app.inject({
      method: 'GET',
      url: `/users/passwordtoken/${token}?firstname=${firstname}&lastname=${lastname}`,
    });

    expect(response.statusCode).toBe(400);
  });

  it('should return 404 if token is not correct', async () => {
    const token = '1294';
    const company = authCompany._id;
    const { identity: { lastname, firstname } } = usersSeedList[3];
    fakeDate.returns(now);

    const response = await app.inject({
      method: 'GET',
      url: `/users/passwordtoken/${token}?firstname=${firstname}&lastname=${lastname}&company=${company}`,
    });

    expect(response.statusCode).toBe(404);
  });

  it('should return 429, renew login code and add 5min lock if token is wrong and user has 2 attempts', async () => {
    const company = authCompany._id;
    const { _id, loginCodeLock, identity: { lastname, firstname } } = usersSeedList[1];
    const token = '1296';
    const fakeNow = new Date(loginCodeLock.lockedUntil).getTime() + 3 * 24 * 60 * 60 * 1000;
    fakeDate.returns(fakeNow);

    const response = await app.inject({
      method: 'GET',
      url: `/users/passwordtoken/${token}?firstname=${firstname}&lastname=${lastname}&company=${company}`,
    });

    expect(response.statusCode).toBe(429);
    expect(response.result.message).toBe('Trop de tentatives. Réessayez plus tard.');

    const lockedUser = await User.findOne({ _id }, { loginCode: 1, loginCodeLock: 1 }).lean();
    expect(lockedUser.loginCode).toBe('5678');
    expect(lockedUser.loginCodeLock.count).toBe(1);
    expect(lockedUser.loginCodeLock.lockedUntil).toEqual(new Date(fakeNow + 5 * 60 * 1000));
  });

  it('should return 429 if token is correct but user is locked', async () => {
    const company = authCompany._id;
    const { loginCode: token, loginCodeLock, identity: { lastname, firstname } } = usersSeedList[1];
    fakeDate.returns(new Date(loginCodeLock.lockedUntil).getTime() - 60 * 1000);

    const response = await app.inject({
      method: 'GET',
      url: `/users/passwordtoken/${token}?firstname=${firstname}&lastname=${lastname}&company=${company}`,
    });

    expect(response.statusCode).toBe(429);
  });

  it('should lock user for a longer time if token is wrong after a first lock', async () => {
    const company = authCompany._id;
    const { _id, loginCodeLock, identity: { lastname, firstname } } = usersSeedList[1];
    const token = '1296';
    const fakeNow = new Date(loginCodeLock.lockedUntil).getTime() + 60 * 1000;
    fakeDate.returns(fakeNow);

    const response = await app.inject({
      method: 'GET',
      url: `/users/passwordtoken/${token}?firstname=${firstname}&lastname=${lastname}&company=${company}`,
    });

    expect(response.statusCode).toBe(429);

    const lockedUser = await User.findOne({ _id }, { loginCodeLock: 1 }).lean();
    expect(lockedUser.loginCodeLock.count).toBe(2);
    expect(lockedUser.loginCodeLock.lockedUntil).toEqual(new Date(fakeNow + 15 * 60 * 1000));
  });

  it('should return 404 if company is not correct', async () => {
    const company = otherCompany._id;
    const { loginCode: token, identity: { lastname, firstname } } = usersSeedList[3];

    const response = await app.inject({
      method: 'GET',
      url: `/users/passwordtoken/${token}?firstname=${firstname}&lastname=${lastname}&company=${company}`,
    });

    expect(response.statusCode).toBe(404);
  });
});

describe('AUTHENTICATION ROUTES - POST /users/forgot-password', () => {
  let forgotPasswordEmail;
  let sendVerificationCodeEmail;
  let sendVerificationCodeSms;
  beforeEach(populateDB);
  beforeEach(() => {
    forgotPasswordEmail = sinon.stub(EmailHelper, 'forgotPasswordEmail');
    sendVerificationCodeEmail = sinon.stub(EmailHelper, 'sendVerificationCodeEmail');
    sendVerificationCodeSms = sinon.stub(SmsHelper, 'sendVerificationCodeSms');
  });
  afterEach(() => {
    forgotPasswordEmail.restore();
    sendVerificationCodeEmail.restore();
    sendVerificationCodeSms.restore();
  });

  it('should send an email to renew password', async () => {
    const userEmail = usersSeedList[0].local.email;
    const response = await app.inject({
      method: 'POST',
      url: '/users/forgot-password',
      payload: { email: userEmail },
    });

    expect(response.statusCode).toBe(200);
    sinon.assert.calledWith(
      forgotPasswordEmail,
      userEmail,
      sinon.match({ token: sinon.match.string, expiresIn: sinon.match.number })
    );
  });

  it('should send a code verification by email if origin mobile and type email', async () => {
    const userEmail = usersSeedList[0].local.email;
    const response = await app.inject({
      method: 'POST',
      url: '/users/forgot-password',
      payload: { email: userEmail, origin: MOBILE, type: EMAIL },
    });

    expect(response.statusCode).toBe(200);
    sinon.assert.calledWith(sendVerificationCodeEmail, userEmail, sinon.match(sinon.match.string));
  });

  it('should return 429 if origin mobile and verification code has already been tried 3 times', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/users/forgot-password',
      payload: { email: usersSeedList[1].local.email, origin: MOBILE, type: EMAIL },
    });

    expect(response.statusCode).toBe(429);
    sinon.assert.notCalled(sendVerificationCodeEmail);
  });

  it('should send a code verification by sms if origin mobile and type phone', async () => {
    const userEmail = usersSeedList[0].local.email;
    const response = await app.inject({
      method: 'POST',
      url: '/users/forgot-password',
      payload: { email: userEmail, origin: MOBILE, type: PHONE },
    });

    expect(response.statusCode).toBe(200);
    sinon.assert.calledWith(sendVerificationCodeSms, usersSeedList[0].contact, sinon.match(sinon.match.string));
  });

  it('should return 409 if origin mobile, type phone and user has no phone', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/users/forgot-password',
      payload: { email: usersSeedList[1].local.email, origin: MOBILE, type: PHONE },
    });

    expect(response.statusCode).toBe(409);
    sinon.assert.notCalled(sendVerificationCodeSms);
  });

  it('should return 400 if origin mobile and wrong type', async () => {
    const userEmail = usersSeedList[0].local.email;
    const response = await app.inject({
      method: 'POST',
      url: '/users/forgot-password',
      payload: { email: userEmail, origin: MOBILE, type: 'SMS' },
    });

    expect(response.statusCode).toBe(400);
    sinon.assert.notCalled(sendVerificationCodeEmail);
  });

  it('should be compatible with old mobile app version', async () => {
    const userEmail = usersSeedList[0].local.email;
    const response = await app.inject({
      method: 'POST',
      url: '/users/forgot-password',
      payload: { email: userEmail },
    });

    expect(response.statusCode).toBe(200);
    expect(response.result.data).toBeDefined();
    sinon.assert.calledWith(
      forgotPasswordEmail,
      userEmail,
      sinon.match({ token: sinon.match.string, expiresIn: sinon.match.number })
    );
  });

  it('should return a 404 error if user does not exist', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/users/forgot-password',
      payload: { email: 't@t.com' },
    });

    expect(response.statusCode).toBe(404);
  });
});
