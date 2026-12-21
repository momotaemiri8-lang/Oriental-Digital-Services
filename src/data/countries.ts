import type { CountryOption, SmsMessage } from '../types';

export const COUNTRIES: CountryOption[] = [
  {
    code: 'US',
    name: 'United States',
    dialCode: '+1',
    numbers: ['+1 202 555 0148', '+1 415 555 0192', '+1 646 555 0135'],
  },
  {
    code: 'GB',
    name: 'United Kingdom',
    dialCode: '+44',
    numbers: ['+44 7700 900412', '+44 7700 900871'],
  },
  {
    code: 'CA',
    name: 'Canada',
    dialCode: '+1',
    numbers: ['+1 416 555 0174', '+1 604 555 0129'],
  },
  {
    code: 'NL',
    name: 'Netherlands',
    dialCode: '+31',
    numbers: ['+31 6 12345678', '+31 6 87654321'],
  },
  {
    code: 'FR',
    name: 'France',
    dialCode: '+33',
    numbers: ['+33 6 12 34 56 78', '+33 6 98 76 54 32'],
  },
  {
    code: 'DE',
    name: 'Germany',
    dialCode: '+49',
    numbers: ['+49 151 23456789', '+49 170 98765432'],
  },
];

/**
 * Sample preview message shown ONLY when no live SMS backend Worker URL is connected.
 */
export function getPreviewSmsMessages(number: string): SmsMessage[] {
  const digits = number.replace(/\D/g, '');
  const seed = digits.slice(-4) || '0148';
  const code = String((Number(seed) * 317 + 482910) % 900000 + 100000);
  const altCode = String((Number(seed) * 193 + 219400) % 900000 + 100000);

  return [
    {
      id: `preview-${seed}-1`,
      sender: 'ServiceAuth',
      text: `Your verification code is ${code}. Do not share this code with anyone.`,
      time: 'Sample preview',
      isSample: true,
    },
    {
      id: `preview-${seed}-2`,
      sender: 'CloudVerify',
      text: `Use one-time passcode ${altCode} to finish confirming your login request.`,
      time: 'Sample preview',
      isSample: true,
    },
  ];
}
