/**
 * Bangladesh mobile numbers in the form Course37 stores them: +880XXXXXXXXXX.
 * Same rules as the Course37 student site (01812345678, 8801812345678,
 * +880 1812-345678 → +8801812345678). Anything else is returned unchanged and
 * the API decides.
 */
export function normalizePhone(phone: string): string {
  let cleaned = phone.trim().replace(/[\s\-()]/g, '');
  if (cleaned.startsWith('+')) cleaned = cleaned.slice(1);
  if (cleaned.startsWith('880')) cleaned = cleaned.slice(3);
  if (cleaned.startsWith('0')) cleaned = cleaned.slice(1);
  if (cleaned.startsWith('1') && cleaned.length === 10) return `+880${cleaned}`;
  return phone.trim();
}

/** At least 10 digits: enough to be a full number rather than just "+880". */
export const isFullPhone = (phone: string) => phone.replace(/\D/g, '').length >= 10;
