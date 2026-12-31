// Web Push（RFC 8291）的 aes128gcm 单记录加密，只使用 Node.js 自带 node:crypto。
// 这里只负责加密；HTTP 发送和 VAPID 签名在 server.js 里。
import { createCipheriv, createECDH, createHmac, randomBytes } from 'node:crypto';

function hmacSha256(key, data) {
  return createHmac('sha256', key).update(data).digest();
}

function withCounter(info, counter) {
  return Buffer.concat([info, Buffer.from([counter])]);
}

/**
 * 把 JSON 负载加密成 Web Push 的 aes128gcm 请求体。
 * @param {{ p256dh: string, auth: string }} subscription 浏览器 PushSubscription 的密钥（base64url）
 * @param {Buffer|Uint8Array|string} payload 明文
 * @param {{ salt?: string, senderPrivateKey?: string, recordSize?: number }} [options] 测试向量用，可省略
 * @returns {Buffer}
 */
export function encryptWebPushPayload(subscription, payload, options = {}) {
  const uaPublic = Buffer.from(String(subscription.p256dh || ''), 'base64url');
  const authSecret = Buffer.from(String(subscription.auth || ''), 'base64url');
  if (uaPublic.length !== 65 || uaPublic[0] !== 0x04) throw new Error('p256dh 不是有效的 P-256 公钥');
  if (authSecret.length !== 16) throw new Error('auth 不是 16 字节的认证密钥');

  const ecdh = createECDH('prime256v1');
  let asPublic;
  if (options.senderPrivateKey) {
    ecdh.setPrivateKey(Buffer.from(String(options.senderPrivateKey), 'base64url'));
    asPublic = ecdh.getPublicKey();
  } else {
    asPublic = ecdh.generateKeys();
  }
  const ecdhSecret = ecdh.computeSecret(uaPublic);
  const salt = options.salt ? Buffer.from(String(options.salt), 'base64url') : randomBytes(16);
  if (salt.length !== 16) throw new Error('salt 不是 16 字节');
  const recordSize = Number(options.recordSize) || 4096;
  const plain = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);

  // RFC 8291 §3.3：先用 auth secret 把 ECDH 共享密钥和两端公钥混成 IKM
  const prkKey = hmacSha256(authSecret, ecdhSecret);
  const keyInfo = Buffer.concat([
    Buffer.from('WebPush: info', 'ascii'),
    Buffer.from([0]),
    uaPublic,
    asPublic,
  ]);
  const ikm = hmacSha256(prkKey, withCounter(keyInfo, 1));

  // RFC 8188：再从 salt + IKM 派生 CEK 和 NONCE
  const prk = hmacSha256(salt, ikm);
  const cekInfo = Buffer.concat([Buffer.from('Content-Encoding: aes128gcm', 'ascii'), Buffer.from([0, 1])]);
  const nonceInfo = Buffer.concat([Buffer.from('Content-Encoding: nonce', 'ascii'), Buffer.from([0, 1])]);
  const contentKey = hmacSha256(prk, cekInfo).subarray(0, 16);
  const nonce = hmacSha256(prk, nonceInfo).subarray(0, 12);

  const record = Buffer.concat([plain, Buffer.from([0x02])]);
  const cipher = createCipheriv('aes-128-gcm', contentKey, nonce);
  const ciphertext = Buffer.concat([cipher.update(record), cipher.final(), cipher.getAuthTag()]);

  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(recordSize, 16);
  header.writeUInt8(asPublic.length, 20);
  return Buffer.concat([header, asPublic, ciphertext]);
}
