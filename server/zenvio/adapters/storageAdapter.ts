import fs from 'node:fs';
import path from 'node:path';
import { v2 as cloudinary } from 'cloudinary';
import { UPLOADS_DIR } from '../../db.ts';
import { uploadFileToFirebaseStorageIfReady } from '../services/firebaseService.ts';

export interface StorageProviderInfo {
  activeDriver: 'cloudinary' | 'local-disk';
  cloudReady: boolean;
  configuredProvider: 'cloudinary' | 'aws-s3' | 'none';
  requiredEnvVars: string[];
  uploadsDir: string;
}

function configureCloudinaryIfPresent(): boolean {
  if (process.env.CLOUDINARY_URL?.trim()) {
    cloudinary.config(true);
    return true;
  }
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (cloudName && apiKey && apiSecret) {
    cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
    return true;
  }
  return false;
}

export interface UploadedStorageResult {
  url: string;
  cloudinaryPublicId: string;
  provider: 'cloudinary' | 'local-disk';
}

export const storageAdapter = {
  getProviderInfo(): StorageProviderInfo {
    const hasCloudinary = configureCloudinaryIfPresent();
    const hasS3 = Boolean(
      process.env.AWS_S3_BUCKET?.trim() && process.env.AWS_ACCESS_KEY_ID?.trim()
    );
    return {
      activeDriver: hasCloudinary ? 'cloudinary' : 'local-disk',
      cloudReady: hasCloudinary || hasS3,
      configuredProvider: hasCloudinary ? 'cloudinary' : hasS3 ? 'aws-s3' : 'none',
      requiredEnvVars: [
        'CLOUDINARY_URL (or CLOUDINARY_CLOUD_NAME + CLOUDINARY_API_KEY + CLOUDINARY_API_SECRET)',
        'AWS_S3_BUCKET + AWS_REGION + AWS_ACCESS_KEY_ID + AWS_SECRET_ACCESS_KEY',
      ],
      uploadsDir: UPLOADS_DIR,
    };
  },

  async persistUploadedFile(input: {
    localFilename: string;
    localFilePath: string;
    clientId: string;
    folder: string;
    mimeType: string;
  }): Promise<UploadedStorageResult> {
    if (configureCloudinaryIfPresent()) {
      const resourceType =
        input.mimeType.startsWith('video/')
          ? 'video'
          : input.mimeType === 'application/pdf'
            ? 'raw'
            : 'image';
      const uploaded = await cloudinary.uploader.upload(input.localFilePath, {
        folder: `zenvio/${input.clientId}/${input.folder.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
        resource_type: resourceType,
      });
      try {
        if (fs.existsSync(input.localFilePath)) fs.unlinkSync(input.localFilePath);
      } catch {
        // ignore temp cleanup warning
      }
      return {
        url: uploaded.secure_url,
        cloudinaryPublicId: uploaded.public_id,
        provider: 'cloudinary',
      };
    }

    try {
      const firebaseStored = await uploadFileToFirebaseStorageIfReady({
        localFilePath: input.localFilePath,
        destinationPath: `zenvio/${input.clientId}/${input.folder.replace(/[^a-zA-Z0-9_-]/g, '_')}/${input.localFilename}`,
        mimeType: input.mimeType,
      });
      if (firebaseStored) {
        return {
          url: firebaseStored.url,
          cloudinaryPublicId: firebaseStored.storageObjectPath,
          provider: 'cloudinary',
        };
      }
    } catch (err) {
      console.warn(
        '[storageAdapter] Firebase Storage unavailable, falling back to local disk:',
        err instanceof Error ? err.message : String(err)
      );
    }

    return {
      url: `/uploads/${input.localFilename}`,
      cloudinaryPublicId: '',
      provider: 'local-disk',
    };
  },

  resolveDiskPath(storedUrl: string): string | null {
    if (!storedUrl.startsWith('/uploads/')) return null;
    const candidate = path.join(UPLOADS_DIR, path.basename(storedUrl));
    return fs.existsSync(candidate) ? candidate : null;
  },

  async deleteStoredAsset(storedUrl: string, cloudinaryPublicId = ''): Promise<void> {
    if (cloudinaryPublicId && configureCloudinaryIfPresent()) {
      try {
        await cloudinary.uploader.destroy(cloudinaryPublicId);
      } catch {
        // ignore cloud cleanup error
      }
    }
    const filePath = this.resolveDiskPath(storedUrl);
    if (!filePath) return;
    try {
      fs.unlinkSync(filePath);
    } catch {
      // ignore disk cleanup failure
    }
  },
};
