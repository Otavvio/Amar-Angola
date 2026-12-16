import { Secret, TOTP } from 'otpauth';

// Uso exclusivamente no servidor. timestampMs deve vir do relógio do servidor,
// nunca do corpo da requisição. Não consome desafios nem cria sessões.
export function validarPassoTotp(segredo, codigo, timestampMs = Date.now()) {
  if (typeof codigo !== 'string' || !/^[0-9]{6}$/.test(codigo)) return null;
  if (typeof segredo !== 'string' || !/^[A-Z2-7]{26,128}$/.test(segredo)) return null;
  if (!Number.isSafeInteger(timestampMs) || timestampMs < 0) return null;
  const secret = Secret.fromBase32(segredo);
  if (secret.base32 !== segredo || secret.bytes.length < 16) return null;
  const totp = new TOTP({ secret, algorithm: 'SHA1', digits: 6, period: 30 });
  const delta = totp.validate({ token: codigo, timestamp: timestampMs, window: 1, afterCounter: -1 });
  // Zero é um resultado válido; null é a única rejeição normal.
  if (delta === null) return null;
  return totp.counter({ timestamp: timestampMs }) + delta;
}
