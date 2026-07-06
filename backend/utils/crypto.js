const crypto = require('crypto');

const algorithm = 'aes-256-cbc';
const secret = process.env.ENCRYPTION_SECRET || process.env.JWT_SECRET || 'data-security-platform-default-secret';
const key = crypto.createHash('sha256').update(secret).digest();

const encryptText = (plainText) => {
  if (!plainText) return { cipherText: '', iv: '' };
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(algorithm, key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plainText), 'utf8'), cipher.final()]);
  return {
    cipherText: encrypted.toString('base64'),
    iv: iv.toString('hex')
  };
};

const decryptText = (cipherText, ivHex) => {
  if (!cipherText || !ivHex) return '';
  const decipher = crypto.createDecipheriv(algorithm, key, Buffer.from(ivHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(cipherText, 'base64')),
    decipher.final()
  ]);
  return decrypted.toString('utf8');
};

module.exports = {
  encryptText,
  decryptText
};
