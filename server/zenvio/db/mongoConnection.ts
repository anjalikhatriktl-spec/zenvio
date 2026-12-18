import mongoose from 'mongoose';

let lastConnectionError = '';

export function isMongoConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export function getMongoStatus() {
  const readyStateMap: Record<number, string> = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return {
    configured: Boolean(process.env.MONGODB_URI?.trim()),
    connected: isMongoConnected(),
    readyState: readyStateMap[mongoose.connection.readyState] || 'unknown',
    databaseName: isMongoConnected() ? mongoose.connection.name : undefined,
    lastError: lastConnectionError || undefined,
  };
}

export async function connectMongoIfConfigured(): Promise<{
  connected: boolean;
  message: string;
}> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    lastConnectionError = '';
    return {
      connected: false,
      message: 'MONGODB_URI not set in .env — running on SQLite (data/socialflow.db).',
    };
  }
  if (isMongoConnected()) {
    return { connected: true, message: `Already connected to MongoDB (${mongoose.connection.name}).` };
  }
  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 8000,
    });
    lastConnectionError = '';
    return { connected: true, message: `Connected to MongoDB Atlas (${mongoose.connection.name}).` };
  } catch (err) {
    lastConnectionError = err instanceof Error ? err.message : 'MongoDB connection error.';
    console.error('MongoDB connection failed (falling back cleanly to SQLite):', lastConnectionError);
    return { connected: false, message: lastConnectionError };
  }
}
