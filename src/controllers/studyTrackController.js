const Boom = require('@hapi/boom');
const StudyTrackHelper = require('../helpers/studyTracks');
const translate = require('../helpers/translate');

const { language } = translate;

const create = async (req) => {
  try {
    await StudyTrackHelper.create(req.payload);

    return { message: translate[language].studyTrackCreated };
  } catch (e) {
    req.log('error', e);
    return Boom.isBoom(e) ? e : Boom.badImplementation(e);
  }
};

const update = async (req) => {
  try {
    await StudyTrackHelper.update(req.params._id, req.payload, req.auth.credentials);

    return { message: translate[language].studyTrackUpdated };
  } catch (e) {
    req.log('error', e);
    return Boom.isBoom(e) ? e : Boom.badImplementation(e);
  }
};

const list = async (req) => {
  try {
    const studyTracks = await StudyTrackHelper.list(req.query);

    return {
      message: studyTracks.length ? translate[language].studyTracksFound : translate[language].studyTracksNotFound,
      data: { studyTracks },
    };
  } catch (e) {
    req.log('error', e);
    return Boom.isBoom(e) ? e : Boom.badImplementation(e);
  }
};

module.exports = { create, update, list };
