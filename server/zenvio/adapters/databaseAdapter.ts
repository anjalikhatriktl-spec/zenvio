import { ZENVIO_MONGOOSE_BLUEPRINTS } from '../models/mongooseSchemas.ts';
import { getMongoStatus } from '../db/mongoConnection.ts';
import { getFirebaseIntegrationStatus } from '../services/firebaseService.ts';
import { getRenderIntegrationStatus } from '../services/renderService.ts';
import { queueAdapter } from './queueAdapter.ts';
import { storageAdapter } from './storageAdapter.ts';

export function getInfrastructureStatus() {
  const mongo = getMongoStatus();
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const smtpConfigured = Boolean(process.env.SMTP_HOST?.trim());

  return {
    database: {
      activeDriver: mongo.connected ? ('mongodb-atlas-mongoose' as const) : ('sqlite-node-native' as const),
      dbPath: 'data/socialflow.db',
      mongoAtlasConfigured: mongo.configured,
      mongoAtlasConnected: mongo.connected,
      mongoReadyState: mongo.readyState,
      mongoDatabaseName: mongo.databaseName,
      mongoLastError: mongo.lastError,
      mongooseCollectionsReady: Object.keys(ZENVIO_MONGOOSE_BLUEPRINTS),
      requiredEnvVars: ['MONGODB_URI'],
    },
    authentication: {
      jwtSecretConfigured: Boolean(process.env.JWT_SECRET?.trim() || process.env.SESSION_SECRET?.trim()),
      jwtExpiresIn: process.env.JWT_EXPIRES_IN?.trim() || '30d',
      tokenTransport: 'HttpOnly HS256 JWT Cookie + Authorization Bearer',
      passwordHashing: 'bcrypt (bcryptjs cost 12) + legacy scrypt upgrade',
    },
    queue: queueAdapter.getProviderInfo(),
    storage: storageAdapter.getProviderInfo(),
    ai: {
      configured: geminiConfigured,
      provider: geminiConfigured ? 'google-gemini' : 'local-template-fallback',
      model: process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite',
    },
    email: {
      configured: smtpConfigured,
      requiredEnvVars: ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS'],
    },
    firebase: getFirebaseIntegrationStatus(),
    render: getRenderIntegrationStatus(),
  };
}
