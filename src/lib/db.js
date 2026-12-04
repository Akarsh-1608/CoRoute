import mongoose from 'mongoose';
import { getMongoUri } from './env.js';

const globalForMongoose = globalThis;

if (!globalForMongoose.__corouteMongoose) {
  globalForMongoose.__corouteMongoose = { conn: null, promise: null };
}

/**
 * Connects to MongoDB using a cached connection across serverless invocations.
 */
export async function connectDB() {
  const cache = globalForMongoose.__corouteMongoose;

  if (cache.conn && mongoose.connection.readyState === 1) {
    return cache.conn;
  }

  if (mongoose.connection.readyState === 1) {
    cache.conn = mongoose.connection;
    return cache.conn;
  }

  if (!cache.promise) {
    const uri = getMongoUri();
    cache.promise = mongoose
      .connect(uri, {
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 8000,
      })
      .then((m) => m.connection)
      .catch((err) => {
        cache.promise = null;
        throw err;
      });
  }

  cache.conn = await cache.promise;
  return cache.conn;
}

/**
 * Executes an operation inside a MongoDB multi-document transaction.
 * Rolls back automatically if the callback throws.
 */
export async function runInTransaction(work) {
  await connectDB();
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
