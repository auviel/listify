/* eslint-disable no-console */
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const config = require('../config');
const Logger = require('../utils/logger');

/**
 * Singleton R2 S3 client
 */
let s3Client = null;

function getR2Client () {
  if (!config.r2.enabled) {
    throw new Error('R2 storage is not enabled or configured');
  }

  if (!s3Client) {
    const endpoint = `https://${config.r2.accountId}.r2.cloudflarestorage.com`;
    Logger.debug(`Initializing R2 S3 client with endpoint ${endpoint}`);

    s3Client = new S3Client({
      region: 'auto',
      endpoint,
      credentials: {
        accessKeyId: config.r2.accessKeyId,
        secretAccessKey: config.r2.secretAccessKey
      }
    });
  }

  return s3Client;
}

/**
 * Upload a buffer to R2 and return its public URL
 * @param {string} key
 * @param {Buffer} buffer
 * @param {string} contentType
 * @returns {Promise<string>}
 */
async function uploadBufferToR2 (key, buffer, contentType = 'application/octet-stream') {
  const client = getR2Client();

  const command = new PutObjectCommand({
    Bucket: config.r2.bucketName,
    Key: key,
    Body: buffer,
    ContentType: contentType,
    ACL: 'public-read'
  });

  await client.send(command);

  if (config.r2.publicBaseUrl) {
    const base = config.r2.publicBaseUrl.replace(/\/+$/, '');
    return `${base}/${encodeURIComponent(key)}`;
  }

  // Fallback to S3 endpoint style URL if no public base URL is configured
  return `https://${config.r2.accountId}.r2.cloudflarestorage.com/${encodeURIComponent(config.r2.bucketName)}/${encodeURIComponent(key)}`;
}

/**
 * Generate a presigned PUT URL for direct browser upload
 * @param {string} key
 * @param {string} contentType
 * @param {number} expiresInSeconds
 * @returns {Promise<string>}
 */
async function getPresignedUploadUrl (key, contentType, expiresInSeconds = 900) {
  const client = getR2Client();

  const command = new PutObjectCommand({
    Bucket: config.r2.bucketName,
    Key: key,
    ContentType: contentType,
    ACL: 'public-read'
  });

  const url = await getSignedUrl(client, command, { expiresIn: expiresInSeconds });
  return url;
}

module.exports = {
  uploadBufferToR2,
  getPresignedUploadUrl
};


