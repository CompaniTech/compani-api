const { ObjectId } = require('mongodb');
const { expect } = require('expect');
const sinon = require('sinon');
const Boom = require('@hapi/boom');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const SinonMongoose = require('../sinonMongoose');
const AuthenticationHelper = require('../../../src/helpers/authentication');
const EmailHelper = require('../../../src/helpers/email');
const SmsHelper = require('../../../src/helpers/sms');
const translate = require('../../../src/helpers/translate');
const { MOBILE, EMAIL, PHONE, AUTHENTICATION, LOGIN_CODE } = require('../../../src/helpers/constants');
const User = require('../../../src/models/User');
const IdentityVerification = require('../../../src/models/IdentityVerification');
const UtilsMock = require('../../utilsMock');

const { language } = translate;

describe('authenticate', () => {
  let findOne;
  let updateOne;
  let compare;
  let encode;
  const sessionUpdate = {
    $unset: { passwordLock: '' },
    $push: {
      refreshSessions: {
        $each: [{
          sessionId: sinon.match.string,
          tokenHash: sinon.match.string,
          createdAt: new Date('2022-09-18T10:00:00.000Z'),
          rotatedAt: new Date('2022-09-18T10:00:00.000Z'),
        }],
        $sort: { rotatedAt: -1 },
        $slice: 5,
      },
    },
  };
  beforeEach(() => {
    findOne = sinon.stub(User, 'findOne');
    updateOne = sinon.stub(User, 'updateOne');
    compare = sinon.stub(bcrypt, 'compare');
    encode = sinon.stub(AuthenticationHelper, 'encode');
    UtilsMock.mockCurrentDate('2022-09-18T10:00:00.000Z');
  });
  afterEach(() => {
    findOne.restore();
    updateOne.restore();
    compare.restore();
    encode.restore();
    UtilsMock.unmockCurrentDate();
  });

  it('should authenticate user, create a session and set firstMobileConnection info', async () => {
    const payload = {
      email: 'toto@email.com',
      password: 'toto',
      origin: 'mobile',
      mobileConnectionMode: AUTHENTICATION,
    };
    const user = { _id: new ObjectId(), local: { password: 'toto' } };
    findOne.returns(SinonMongoose.stubChainedQueries(user, ['select', 'lean']));
    compare.returns(true);
    encode.returns('token');

    const result = await AuthenticationHelper.authenticate(payload);

    expect(result).toEqual({
      token: 'token',
      tokenExpireDate: '2022-09-19T10:00:00.000Z',
      refreshToken: expect.any(String),
      user: { _id: user._id.toHexString() },
    });
    SinonMongoose.calledOnceWithExactly(
      findOne,
      [
        { query: 'findOne', args: [{ 'local.email': 'toto@email.com' }] },
        { query: 'select', args: ['local'] },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledWithExactly(updateOne.getCall(0), { _id: user._id }, sessionUpdate, { timestamps: false });
    sinon.assert.calledWithExactly(
      updateOne.getCall(1),
      { _id: user._id, firstMobileConnectionDate: { $exists: false } },
      {
        $set: { firstMobileConnectionDate: '2022-09-18T10:00:00.000Z', firstMobileConnectionMode: AUTHENTICATION },
        $unset: { loginCode: '', loginCodeLock: '' },
      }
    );
    sinon.assert.calledOnceWithExactly(compare, payload.password, 'toto');
    sinon.assert.calledOnceWithExactly(encode, { _id: user._id.toHexString() });
  });

  it('should authenticate user but not set firstMobileConnection info (authentication from webapp)', async () => {
    const payload = { email: 'toto@email.com', password: 'toto', origin: 'webapp' };
    const user = { _id: new ObjectId(), local: { password: 'toto' } };

    findOne.returns(SinonMongoose.stubChainedQueries(user, ['select', 'lean']));
    compare.returns(true);
    encode.returns('token');

    const result = await AuthenticationHelper.authenticate(payload);

    expect(result).toEqual({
      token: 'token',
      tokenExpireDate: '2022-09-19T10:00:00.000Z',
      refreshToken: expect.any(String),
      user: { _id: user._id.toHexString() },
    });
    sinon.assert.calledOnceWithExactly(updateOne, { _id: user._id }, sessionUpdate, { timestamps: false });
    sinon.assert.calledOnceWithExactly(compare, payload.password, 'toto');
    sinon.assert.calledOnceWithExactly(encode, { _id: user._id.toHexString() });
  });

  it('should authenticate user but not set firstMobileConnection info (this info is already set)', async () => {
    const payload = {
      email: 'toto@email.com',
      password: 'toto',
      origin: 'mobile',
      mobileConnectionMode: AUTHENTICATION,
    };
    const user = {
      _id: new ObjectId(),
      local: { password: 'toto' },
      firstMobileConnectionDate: '2020-12-08T13:45:25.437Z',
      firstMobileConnectionMode: LOGIN_CODE,
    };

    findOne.returns(SinonMongoose.stubChainedQueries(user, ['select', 'lean']));
    compare.returns(true);
    encode.returns('token');

    await AuthenticationHelper.authenticate(payload);

    sinon.assert.calledOnceWithExactly(updateOne, { _id: user._id }, sessionUpdate, { timestamps: false });
  });

  it('should throw an error if user does not exist', async () => {
    const payload = { email: 'toto@email.com', password: '123456!eR' };

    try {
      findOne.returns(SinonMongoose.stubChainedQueries(null, ['select', 'lean']));

      await AuthenticationHelper.authenticate(payload);
    } catch (e) {
      expect(e.output.statusCode).toEqual(401);
    } finally {
      sinon.assert.notCalled(updateOne);
      sinon.assert.calledOnceWithExactly(compare, '123456!eR', '');
      sinon.assert.notCalled(encode);
    }
  });

  it('should throw an error if password is wrong', async () => {
    const payload = { email: 'toto@email.com', password: '123456!eR' };
    try {
      findOne.returns(SinonMongoose.stubChainedQueries(
        { _id: new ObjectId(), local: { password: 'password_hash' } },
        ['select', 'lean']
      ));
      compare.returns(false);

      await AuthenticationHelper.authenticate(payload);
    } catch (e) {
      expect(e.output.statusCode).toEqual(401);
    } finally {
      sinon.assert.notCalled(updateOne);
      sinon.assert.calledOnceWithExactly(compare, '123456!eR', 'password_hash');
      sinon.assert.notCalled(encode);
    }
  });
});

describe('refreshToken', () => {
  let findOneAndUpdate;
  let findOne;
  let updateOne;
  let encode;
  const userId = new ObjectId();
  const tokenHash = AuthenticationHelper.hashRefreshToken('refreshToken');
  beforeEach(() => {
    findOneAndUpdate = sinon.stub(User, 'findOneAndUpdate');
    findOne = sinon.stub(User, 'findOne');
    updateOne = sinon.stub(User, 'updateOne');
    encode = sinon.stub(AuthenticationHelper, 'encode');
    UtilsMock.mockCurrentDate('2022-09-18T10:00:00.000Z');
  });
  afterEach(() => {
    findOneAndUpdate.restore();
    findOne.restore();
    updateOne.restore();
    encode.restore();
    UtilsMock.unmockCurrentDate();
  });

  it('should replace the refresh token and return it', async () => {
    findOneAndUpdate.returns(SinonMongoose.stubChainedQueries({ _id: userId }, ['lean']));
    encode.returns('token');

    const result = await AuthenticationHelper.refreshToken('refreshToken');

    expect(result).toEqual({
      token: 'token',
      tokenExpireDate: '2022-09-19T10:00:00.000Z',
      refreshToken: expect.any(String),
      user: { _id: userId.toHexString() },
    });
    expect(result.refreshToken).not.toEqual('refreshToken');
    SinonMongoose.calledOnceWithExactly(
      findOneAndUpdate,
      [
        {
          query: 'findOneAndUpdate',
          args: [
            {
              refreshSessions: {
                $elemMatch: { tokenHash, rotatedAt: { $gt: new Date('2022-06-20T10:00:00.000Z') } },
              },
            },
            {
              $set: {
                'refreshSessions.$.sessionId': sinon.match.string,
                'refreshSessions.$.tokenHash': AuthenticationHelper.hashRefreshToken(result.refreshToken),
                'refreshSessions.$.previousTokenHash': tokenHash,
                'refreshSessions.$.rotatedAt': new Date('2022-09-18T10:00:00.000Z'),
              },
            },
            { projection: { _id: 1 }, timestamps: false },
          ],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.notCalled(findOne);
    sinon.assert.calledOnceWithExactly(encode, { _id: userId.toHexString() });
  });

  it('should return a new token without new refresh token if previous refresh token is used again quickly',
    async () => {
      findOneAndUpdate.returns(SinonMongoose.stubChainedQueries(null, ['lean']));
      findOne.returns(SinonMongoose.stubChainedQueries(
        { _id: userId, refreshSessions: [{ rotatedAt: new Date('2022-09-18T09:59:50.000Z') }] },
        ['lean']
      ));
      encode.returns('token');

      const result = await AuthenticationHelper.refreshToken('refreshToken');

      expect(result).toEqual({
        token: 'token',
        tokenExpireDate: '2022-09-19T10:00:00.000Z',
        user: { _id: userId.toHexString() },
      });
      SinonMongoose.calledOnceWithExactly(
        findOne,
        [
          { query: 'findOne', args: [{ 'refreshSessions.previousTokenHash': tokenHash }, { 'refreshSessions.$': 1 }] },
          { query: 'lean' },
        ]
      );
      sinon.assert.notCalled(updateOne);
    });

  it('should remove the session and throw an error if previous refresh token is used again later', async () => {
    try {
      findOneAndUpdate.returns(SinonMongoose.stubChainedQueries(null, ['lean']));
      findOne.returns(SinonMongoose.stubChainedQueries(
        { _id: userId, refreshSessions: [{ rotatedAt: new Date('2022-09-18T09:00:00.000Z') }] },
        ['lean']
      ));

      await AuthenticationHelper.refreshToken('refreshToken');
    } catch (e) {
      expect(e.output.statusCode).toEqual(401);
    } finally {
      sinon.assert.calledOnceWithExactly(
        updateOne,
        { _id: userId },
        { $pull: { refreshSessions: { previousTokenHash: tokenHash } } },
        { timestamps: false }
      );
      sinon.assert.notCalled(encode);
    }
  });

  it('should throw an error if refresh token is unknown', async () => {
    try {
      findOneAndUpdate.returns(SinonMongoose.stubChainedQueries(null, ['lean']));
      findOne.returns(SinonMongoose.stubChainedQueries(null, ['lean']));

      await AuthenticationHelper.refreshToken('refreshToken');
    } catch (e) {
      expect(e.output.statusCode).toEqual(401);
    } finally {
      sinon.assert.notCalled(updateOne);
      sinon.assert.notCalled(encode);
    }
  });

  it('should keep the session id of the refresh token when it is replaced', async () => {
    findOneAndUpdate.returns(SinonMongoose.stubChainedQueries({ _id: userId }, ['lean']));
    encode.returns('token');

    const result = await AuthenticationHelper.refreshToken('sessionId.secret');

    expect(result.refreshToken.startsWith('sessionId.')).toBe(true);
    SinonMongoose.calledOnceWithExactly(
      findOneAndUpdate,
      [
        {
          query: 'findOneAndUpdate',
          args: [
            {
              refreshSessions: {
                $elemMatch: {
                  tokenHash: AuthenticationHelper.hashRefreshToken('sessionId.secret'),
                  rotatedAt: { $gt: new Date('2022-06-20T10:00:00.000Z') },
                },
              },
            },
            {
              $set: {
                'refreshSessions.$.sessionId': 'sessionId',
                'refreshSessions.$.tokenHash': AuthenticationHelper.hashRefreshToken(result.refreshToken),
                'refreshSessions.$.previousTokenHash': AuthenticationHelper.hashRefreshToken('sessionId.secret'),
                'refreshSessions.$.rotatedAt': new Date('2022-09-18T10:00:00.000Z'),
              },
            },
            { projection: { _id: 1 }, timestamps: false },
          ],
        },
        { query: 'lean' },
      ]
    );
  });

  it('should remove the session and throw an error if an old refresh token of a session is used', async () => {
    try {
      findOneAndUpdate.returns(SinonMongoose.stubChainedQueries(null, ['lean']));
      findOne.returns(SinonMongoose.stubChainedQueries(null, ['lean']));

      await AuthenticationHelper.refreshToken('sessionId.oldSecret');
    } catch (e) {
      expect(e.output.statusCode).toEqual(401);
    } finally {
      sinon.assert.calledOnceWithExactly(
        updateOne,
        { 'refreshSessions.sessionId': 'sessionId' },
        { $pull: { refreshSessions: { sessionId: 'sessionId' } } },
        { timestamps: false }
      );
      sinon.assert.notCalled(encode);
    }
  });
});

describe('logout', () => {
  let updateOne;
  beforeEach(() => {
    updateOne = sinon.stub(User, 'updateOne');
  });
  afterEach(() => {
    updateOne.restore();
  });

  it('should remove the session of the refresh token', async () => {
    const tokenHash = AuthenticationHelper.hashRefreshToken('refreshToken');

    await AuthenticationHelper.logout('refreshToken');

    sinon.assert.calledOnceWithExactly(
      updateOne,
      { 'refreshSessions.tokenHash': tokenHash },
      { $pull: { refreshSessions: { tokenHash } } },
      { timestamps: false }
    );
  });

  it('should do nothing if there is no refresh token', async () => {
    await AuthenticationHelper.logout(undefined);

    sinon.assert.notCalled(updateOne);
  });
});

describe('updatePassword', () => {
  let findOneAndUpdate;
  beforeEach(() => {
    findOneAndUpdate = sinon.stub(User, 'findOneAndUpdate');
  });
  afterEach(() => {
    findOneAndUpdate.restore();
  });

  it('should update a user password', async () => {
    const userId = new ObjectId();
    const payload = { local: { password: '123456!eR' } };

    findOneAndUpdate.returns(SinonMongoose.stubChainedQueries(
      { _id: userId, local: { password: '123456!eR' } },
      ['lean']
    ));

    const result = await AuthenticationHelper.updatePassword(userId, payload);

    expect(result).toEqual({ _id: userId, local: { password: '123456!eR' } });
    SinonMongoose.calledOnceWithExactly(
      findOneAndUpdate,
      [
        {
          query: 'findOneAndUpdate',
          args: [
            { _id: userId },
            {
              $set: { 'local.password': '123456!eR', refreshSessions: [] },
              $unset: { passwordToken: '', passwordLock: '' },
            },
            { new: true },
          ],
        },
        { query: 'lean' },
      ]
    );
  });
});

describe('sendToken', () => {
  let encode;
  let updateOne;
  beforeEach(() => {
    encode = sinon.stub(AuthenticationHelper, 'encode');
    updateOne = sinon.stub(User, 'updateOne');
  });
  afterEach(() => {
    encode.restore();
    updateOne.restore();
  });

  it('should return token with user', async () => {
    const email = 'carolyn@alenvi.io';
    const user = { _id: new ObjectId(), local: { email } };
    const userPayload = { _id: user._id, email };

    encode.returns('1234567890');

    const result = await AuthenticationHelper.sendToken(user);
    expect(result).toEqual({ token: '1234567890', user: userPayload });
    sinon.assert.calledWithExactly(encode, userPayload);
    sinon.assert.notCalled(updateOne);
  });

  it('should remove login code lock of user', async () => {
    const email = 'carolyn@alenvi.io';
    const user = { _id: new ObjectId(), local: { email }, loginCodeLock: { attempts: 2 } };
    const userPayload = { _id: user._id, email };

    encode.returns('1234567890');

    const result = await AuthenticationHelper.sendToken(user);

    expect(result).toEqual({ token: '1234567890', user: userPayload });
    sinon.assert.calledOnceWithExactly(
      updateOne,
      { _id: user._id },
      { $unset: { loginCodeLock: '' } },
      { timestamps: false }
    );
  });
});

describe('createPasswordToken', () => {
  let generatePasswordTokenStub;

  beforeEach(() => {
    generatePasswordTokenStub = sinon.stub(AuthenticationHelper, 'generatePasswordToken');
  });
  afterEach(() => {
    generatePasswordTokenStub.restore();
  });

  it('should return a new password token', async () => {
    const email = 'toto@toto.com';
    generatePasswordTokenStub.returns({ token: '123456789' });

    const passwordToken = await AuthenticationHelper.createPasswordToken(email);

    sinon.assert.calledOnceWithExactly(generatePasswordTokenStub, email, 24 * 3600 * 1000);
    expect(passwordToken).toEqual({ token: '123456789' });
  });
});

describe('forgotPassword', () => {
  let forgotPasswordEmail;
  let sendVerificationCodeEmail;
  let sendVerificationCodeSms;
  let generatePasswordTokenStub;
  let identityVerificationFindOne;
  let identityVerificationUpdateOne;
  let identityVerificationCreate;
  let codeVerification;
  let userFindOne;

  beforeEach(() => {
    forgotPasswordEmail = sinon.stub(EmailHelper, 'forgotPasswordEmail');
    sendVerificationCodeEmail = sinon.stub(EmailHelper, 'sendVerificationCodeEmail');
    sendVerificationCodeSms = sinon.stub(SmsHelper, 'sendVerificationCodeSms');
    generatePasswordTokenStub = sinon.stub(AuthenticationHelper, 'generatePasswordToken');
    identityVerificationFindOne = sinon.stub(IdentityVerification, 'findOne');
    identityVerificationUpdateOne = sinon.stub(IdentityVerification, 'updateOne');
    identityVerificationCreate = sinon.stub(IdentityVerification, 'create');
    codeVerification = sinon.stub(crypto, 'randomInt');
    userFindOne = sinon.stub(User, 'findOne');
  });
  afterEach(() => {
    forgotPasswordEmail.restore();
    sendVerificationCodeEmail.restore();
    sendVerificationCodeSms.restore();
    generatePasswordTokenStub.restore();
    identityVerificationFindOne.restore();
    identityVerificationUpdateOne.restore();
    identityVerificationCreate.restore();
    codeVerification.restore();
    userFindOne.restore();
  });

  it('should return a new access token after checking reset password token', async () => {
    const email = 'toto@toto.com';
    generatePasswordTokenStub.returns({ token: '123456789' });
    forgotPasswordEmail.returns({ sent: true });

    const result = await AuthenticationHelper.forgotPassword({ email });

    expect(result).toEqual({ sent: true });
    sinon.assert.calledOnceWithExactly(generatePasswordTokenStub, email, 3600000);
    sinon.assert.calledWithExactly(forgotPasswordEmail, email, { token: '123456789' });
    sinon.assert.notCalled(sendVerificationCodeEmail);
    sinon.assert.notCalled(identityVerificationFindOne);
    sinon.assert.notCalled(identityVerificationUpdateOne);
    sinon.assert.notCalled(identityVerificationCreate);
    sinon.assert.notCalled(codeVerification);
    sinon.assert.notCalled(userFindOne);
    sinon.assert.notCalled(sendVerificationCodeSms);
  });

  it('should create and send a verification code if origin mobile and type email', async () => {
    const email = 'toto@toto.com';
    codeVerification.returns(1999);
    sendVerificationCodeEmail.returns({ sent: true });
    identityVerificationFindOne.returns(SinonMongoose.stubChainedQueries(null, ['lean']));

    const result = await AuthenticationHelper.forgotPassword({ email, origin: MOBILE, type: EMAIL });

    expect(result).toEqual({ sent: true });
    sinon.assert.calledWithExactly(sendVerificationCodeEmail, email, '1999');
    sinon.assert.notCalled(forgotPasswordEmail);
    sinon.assert.notCalled(generatePasswordTokenStub);
    sinon.assert.notCalled(sendVerificationCodeSms);
    sinon.assert.notCalled(userFindOne);
    sinon.assert.notCalled(identityVerificationUpdateOne);
    sinon.assert.calledOnceWithExactly(codeVerification, 1000, 10000);
    SinonMongoose.calledOnceWithExactly(
      identityVerificationFindOne,
      [{ query: 'findOne', args: [{ email }, { updatedAt: 1 }] }, { query: 'lean' }]
    );
    sinon.assert.calledOnceWithExactly(identityVerificationCreate, { email, code: '1999' });
  });

  it('should only update code if verification code was created less than one hour ago', async () => {
    const email = 'toto@toto.com';
    const verification = { _id: new ObjectId(), updatedAt: new Date(Date.now() - 30 * 60 * 1000) };
    codeVerification.returns(1999);
    sendVerificationCodeEmail.returns({ sent: true });
    identityVerificationFindOne.returns(SinonMongoose.stubChainedQueries(verification, ['lean']));

    const result = await AuthenticationHelper.forgotPassword({ email, origin: MOBILE, type: EMAIL });

    expect(result).toEqual({ sent: true });
    sinon.assert.calledWithExactly(sendVerificationCodeEmail, email, '1999');
    sinon.assert.calledOnceWithExactly(
      identityVerificationUpdateOne,
      { _id: verification._id },
      { $set: { code: '1999' } }
    );
    sinon.assert.notCalled(identityVerificationCreate);
  });

  it('should update code and reset attempts if verification code was created more than one hour ago', async () => {
    const email = 'toto@toto.com';
    const verification = { _id: new ObjectId(), updatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000) };
    codeVerification.returns(1999);
    sendVerificationCodeEmail.returns({ sent: true });
    identityVerificationFindOne.returns(SinonMongoose.stubChainedQueries(verification, ['lean']));

    await AuthenticationHelper.forgotPassword({ email, origin: MOBILE, type: EMAIL });

    sinon.assert.calledOnceWithExactly(
      identityVerificationUpdateOne,
      { _id: verification._id },
      { $set: { code: '1999', attempts: 0 } }
    );
    sinon.assert.notCalled(identityVerificationCreate);
  });

  it('should send a code verification if origin mobile and type phone', async () => {
    const email = 'toto@toto.com';
    const user = { local: { email: 'toto@toto.com' }, contact: { phone: '0687654321', countryCode: '+33' } };
    codeVerification.returns(1999);
    sendVerificationCodeSms.returns({ phone: '0687654321', countryCode: '+33' });
    userFindOne.returns(SinonMongoose.stubChainedQueries(user, ['lean']));
    identityVerificationFindOne.returns(SinonMongoose.stubChainedQueries(null, ['lean']));

    const result = await AuthenticationHelper.forgotPassword({ email, origin: MOBILE, type: PHONE });

    expect(result).toEqual({ phone: '0687654321', countryCode: '+33' });
    sinon.assert.notCalled(sendVerificationCodeEmail);
    sinon.assert.notCalled(forgotPasswordEmail);
    sinon.assert.notCalled(generatePasswordTokenStub);
    SinonMongoose.calledOnceWithExactly(
      userFindOne,
      [{ query: 'findOne', args: [{ 'local.email': email }, { contact: 1 }] }, { query: 'lean' }]
    );
    sinon.assert.calledOnceWithExactly(sendVerificationCodeSms, { phone: '0687654321', countryCode: '+33' }, '1999');
    sinon.assert.calledOnceWithExactly(identityVerificationCreate, { email, code: '1999' });
  });
});

describe('generatePasswordToken', () => {
  let findOneAndUpdate;
  let fakeDate;
  const date = new Date('2020-01-13');
  beforeEach(() => {
    findOneAndUpdate = sinon.stub(User, 'findOneAndUpdate');
    fakeDate = sinon.useFakeTimers(date);
  });
  afterEach(() => {
    findOneAndUpdate.restore();
    fakeDate.restore();
  });

  it('should throw an error if user does not exist', async () => {
    try {
      findOneAndUpdate.returns(SinonMongoose.stubChainedQueries(null, ['lean']));

      await AuthenticationHelper.generatePasswordToken('toto@toto.com', 3600000);
    } catch (e) {
      expect(e).toEqual(Boom.notFound(translate[language].userNotFound));
    } finally {
      SinonMongoose.calledOnceWithExactly(
        findOneAndUpdate,
        [
          {
            query: 'findOneAndUpdate',
            args: [
              { 'local.email': 'toto@toto.com' },
              { $set: { passwordToken: { token: sinon.match.string, expiresIn: date.getTime() + 3600000 } } },
              { new: true },
            ],
          },
          { query: 'lean' },
        ]
      );
    }
  });

  it('should return a new access token after checking reset password token', async () => {
    const user = {
      _id: new ObjectId(),
      local: { email: 'toto@toto.com' },
      passwordToken: { token: sinon.match.string, expiresIn: date.getTime() + 3600000 },
    };

    findOneAndUpdate.returns(SinonMongoose.stubChainedQueries(user, ['lean']));

    const result = await AuthenticationHelper.generatePasswordToken('toto@toto.com', 3600000);

    expect(result).toEqual({ token: expect.any(String), expiresIn: date.getTime() + 3600000 });
    SinonMongoose.calledOnceWithExactly(
      findOneAndUpdate,
      [
        {
          query: 'findOneAndUpdate',
          args: [
            { 'local.email': 'toto@toto.com' },
            { $set: { passwordToken: { token: sinon.match.string, expiresIn: date.getTime() + 3600000 } } },
            { new: true },
          ],
        },
        { query: 'lean' },
      ]
    );
  });
});
