/**
 * Cloudflare R2 Upload Service
 * ==============================
 * S3-compatible storage for FIR PDFs.
 *
 * Env vars needed:
 *   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY,
 *   R2_BUCKET_NAME, R2_PUBLIC_URL (optional — for public access)
 */

const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const fs = require('fs');
const path = require('path');

// Initialize R2 client (S3-compatible)
function getR2Client() {
  const accountId = process.env.R2_ACCOUNT_ID;
  if (!accountId) {
    console.warn('⚠️  R2_ACCOUNT_ID not set — PDF uploads will only be stored locally');
    return null;
  }

  return new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    },
  });
}

const BUCKET = process.env.R2_BUCKET_NAME || 'fir-analysis-pdfs';

/**
 * Upload a file to R2
 * @param {string} localFilePath - Path to the local file
 * @param {string} originalName - Original filename
 * @returns {Promise<{success: boolean, key: string, url: string}>}
 */
async function uploadToR2(localFilePath, originalName) {
  const client = getR2Client();
  if (!client) {
    return { success: false, key: null, url: localFilePath, error: 'R2 not configured' };
  }

  try {
    const fileBuffer = fs.readFileSync(localFilePath);
    const timestamp = Date.now();
    const sanitizedName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const key = `fir-pdfs/${timestamp}-${sanitizedName}`;

    const command = new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: fileBuffer,
      ContentType: 'application/pdf',
      Metadata: {
        'original-name': originalName,
        'upload-date': new Date().toISOString(),
      },
    });

    await client.send(command);

    // Build the public URL
    const publicUrl = process.env.R2_PUBLIC_URL
      ? `${process.env.R2_PUBLIC_URL}/${key}`
      : `https://${BUCKET}.${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${key}`;

    console.log(`☁️  Uploaded to R2: ${key}`);

    return { success: true, key, url: publicUrl };
  } catch (err) {
    console.error('❌ R2 upload error:', err.message);
    return { success: false, key: null, url: localFilePath, error: err.message };
  }
}

/**
 * Delete a file from R2
 * @param {string} key - R2 object key
 */
async function deleteFromR2(key) {
  const client = getR2Client();
  if (!client || !key) return;

  try {
    await client.send(new DeleteObjectCommand({
      Bucket: BUCKET,
      Key: key,
    }));
    console.log(`🗑️  Deleted from R2: ${key}`);
  } catch (err) {
    console.error('❌ R2 delete error:', err.message);
  }
}

/**
 * Get a readable stream for a file from R2
 * @param {string} key - R2 object key
 * @returns {Promise<ReadableStream>}
 */
async function getFileStream(key) {
  const client = getR2Client();
  if (!client || !key) return null;

  try {
    const command = new GetObjectCommand({
      Bucket: BUCKET,
      Key: key,
    });

    const response = await client.send(command);
    return response.Body; // Retrieve the readable stream
  } catch (err) {
    console.error('❌ R2 download error:', err.message);
    return null;
  }
}

module.exports = { uploadToR2, deleteFromR2, getFileStream };
