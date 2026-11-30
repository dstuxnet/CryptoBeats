import { S3Client } from '@aws-sdk/client-s3';

export const filebase = new S3Client({
  endpoint: 'https://s3.filebase.io',
  region: 'auto',
  requestChecksumCalculation: "WHEN_REQUIRED",
  credentials: {
    accessKeyId: import.meta.env.VITE_FILEBASE_ACCESS_KEY_ID,
    secretAccessKey: import.meta.env.VITE_FILEBASE_SECRET_ACCESS_KEY,
  },
});