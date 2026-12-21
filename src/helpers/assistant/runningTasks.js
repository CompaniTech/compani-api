const crypto = require('crypto');
const Boom = require('@hapi/boom');
const UtilsHelper = require('../utils');
const { PENDING } = require('../constants');

const MAX_RUNNING_PER_USER = 2;
const MAX_RUNNING = 5;
const RESULT_TTL_MS = 10 * 60 * 1000;

const tasks = new Map();

const purgeExpired = () => {
  const now = Date.now();
  for (const [id, task] of tasks) {
    if (task.status !== PENDING && now - task.finishedAt > RESULT_TTL_MS) tasks.delete(id);
  }
};

const toError = (e) => {
  if (Boom.isBoom(e)) return { statusCode: e.output.statusCode, message: e.message };

  console.error('[assistant]', e);

  return { statusCode: 500, message: 'Erreur lors de l\'interrogation de l\'assistant.' };
};

exports.start = (credentials, run) => {
  purgeExpired();

  const userId = credentials._id;
  const runningTasks = [...tasks.values()].filter(task => task.status === PENDING);
  const userTasks = runningTasks.filter(task => UtilsHelper.areObjectIdsEquals(task.userId, userId));
  if (runningTasks.length >= MAX_RUNNING || userTasks.length >= MAX_RUNNING_PER_USER) {
    throw Boom.tooManyRequests('Trop de questions en cours : réessayez dans un instant.');
  }

  const taskId = crypto.randomUUID();
  const task = { userId, status: PENDING };
  tasks.set(taskId, task);

  Promise.resolve()
    .then(run)
    .then(
      response => Object.assign(task, { status: 'done', response, finishedAt: Date.now() }),
      e => Object.assign(task, { status: 'error', error: toError(e), finishedAt: Date.now() })
    );

  return taskId;
};

exports.get = (taskId, credentials) => {
  purgeExpired();

  const task = tasks.get(taskId);
  if (!task || !UtilsHelper.areObjectIdsEquals(task.userId, credentials._id)) throw Boom.notFound();

  const { status, response, error } = task;

  return { status, ...response && { response }, ...error && { error } };
};

exports.reset = () => tasks.clear();
