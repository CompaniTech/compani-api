const sinon = require('sinon');
const { ObjectId } = require('mongodb');
const Boom = require('@hapi/boom');
const { expect } = require('expect');
const RunningTasks = require('../../../../src/helpers/assistant/runningTasks');
const { PENDING } = require('../../../../src/helpers/constants');

describe('runningTasks', () => {
  const credentials = [
    { _id: new ObjectId().toHexString() },
    { _id: new ObjectId().toHexString() },
    { _id: new ObjectId().toHexString() },
    { _id: new ObjectId().toHexString() },
    { _id: new ObjectId().toHexString() },
  ];
  const flush = () => new Promise((resolve) => { setImmediate(resolve); });
  const waiting = () => {
    const task = {};
    task.promise = new Promise((resolve, reject) => { Object.assign(task, { resolve, reject }); });

    return task;
  };

  beforeEach(() => RunningTasks.reset());

  it('should keep the task pending until the answer is ready, then return it', async () => {
    const task = waiting();

    const taskId = RunningTasks.start(credentials[0], () => task.promise);

    expect(RunningTasks.get(taskId, credentials[0])).toEqual({ status: PENDING });

    task.resolve({ spec: { collection: 'courses' }, result: { documents: [] } });
    await flush();

    expect(RunningTasks.get(taskId, credentials[0])).toEqual({
      status: 'done',
      response: { spec: { collection: 'courses' }, result: { documents: [] } },
    });
  });

  it('should return the status and the message of a refusal, and hide an unexpected error', async () => {
    const consoleError = sinon.stub(console, 'error');
    const refused = RunningTasks.start(credentials[0], () => Promise.reject(Boom.badRequest('Question refusée')));
    const bug = RunningTasks.start(credentials[0], () => { throw new TypeError('bug interne'); });
    await flush();
    consoleError.restore();

    expect(RunningTasks.get(refused, credentials[0])).toEqual({
      status: 'error',
      error: { statusCode: 400, message: 'Question refusée' },
    });
    expect(RunningTasks.get(bug, credentials[0]).error).toEqual({
      statusCode: 500,
      message: 'Erreur lors de l\'interrogation de l\'assistant.',
    });
    sinon.assert.calledOnce(consoleError);
  });

  it('should only give a task to the user who asked the question', () => {
    const taskId = RunningTasks.start(credentials[0], () => waiting().promise);

    for (const [id, user] of [[taskId, credentials[1]], ['inconnu', credentials[0]]]) {
      try {
        RunningTasks.get(id, user);
        expect(true).toBe(false);
      } catch (e) {
        expect(e.output.statusCode).toBe(404);
      }
    }
  });

  it('should limit the questions running at the same time, by user and in total', async () => {
    const pending = () => waiting().promise;
    const refusedWith = (userIndex) => {
      try {
        RunningTasks.start(credentials[userIndex], pending);
        return null;
      } catch (e) {
        return e.output.statusCode;
      }
    };

    RunningTasks.start(credentials[0], pending);
    RunningTasks.start(credentials[0], pending);
    expect(refusedWith(0)).toBe(429);

    RunningTasks.start(credentials[1], pending);
    RunningTasks.start(credentials[2], pending);
    RunningTasks.start(credentials[3], pending);
    expect(refusedWith(4)).toBe(429);
  });

  it('should forget a finished task after ten minutes', async () => {
    const clock = sinon.useFakeTimers({ now: 0, toFake: ['Date'] });
    const taskId = RunningTasks.start(credentials[0], () => Promise.resolve({ spec: {}, result: {} }));
    await flush();

    clock.tick(10 * 60 * 1000);
    expect(RunningTasks.get(taskId, credentials[0]).status).toBe('done');

    clock.tick(1);
    try {
      RunningTasks.get(taskId, credentials[0]);
      expect(true).toBe(false);
    } catch (e) {
      expect(e.output.statusCode).toBe(404);
    } finally {
      clock.restore();
    }
  });
});
