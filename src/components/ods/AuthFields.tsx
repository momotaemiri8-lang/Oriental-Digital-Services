import { Eye, EyeOff } from 'lucide-react';
import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';

export const fieldClass =
  'w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white placeholder:text-[#5C5C5C] transition focus:border-[#D4AF37]/60 focus:outline-none';

export function passwordStrength(password: string): { score: number; label: string } {
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;
  const labels = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'];
  return { score, label: password ? labels[score] : '' };
}

interface PasswordFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  minLength?: number;
  autoComplete?: string;
  showStrength?: boolean;
  invalid?: boolean;
  describedBy?: string;
}

export function PasswordField({
  id,
  value,
  onChange,
  required,
  minLength,
  autoComplete,
  showStrength = false,
  invalid = false,
  describedBy,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const strength = passwordStrength(value);
  const barColour = strength.score >= 3 ? 'bg-emerald-400' : strength.score >= 2 ? 'bg-[#FACC15]' : 'bg-rose-400';
  return (
    <div>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={required}
          minLength={minLength}
          autoComplete={autoComplete}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={`${fieldClass} pr-12`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[#A3A3A3] transition hover:text-white"
        >
          {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>
      {showStrength && value && (
        <div className="mt-2 flex items-center gap-3" aria-live="polite">
          <div className="flex flex-1 gap-1" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={`h-1 flex-1 ${i < strength.score ? barColour : 'bg-[#2A2A2A]'}`} />
            ))}
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#A3A3A3]">{strength.label}</span>
        </div>
      )}
    </div>
  );
}

interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  disabled?: boolean;
  autoFocus?: boolean;
  label?: string;
}

/** Six separate boxes: typing advances, Backspace retreats, pasting fills all boxes. */
export function OtpInput({ value, onChange, length = 6, disabled, autoFocus, label = 'Verification code' }: OtpInputProps) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (autoFocus) refs.current[0]?.focus();
  }, [autoFocus]);

  const put = (index: number, raw: string) => {
    const digit = raw.replace(/\D/g, '');
    if (!digit) return;
    const next = (value.slice(0, index) + digit + value.slice(index + 1)).slice(0, length);
    onChange(next);
    refs.current[Math.min(index + digit.length, length - 1)]?.focus();
  };

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!digits) return;
    e.preventDefault();
    onChange(digits);
    refs.current[Math.min(digits.length, length - 1)]?.focus();
  };

  const onKey = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (value[index]) {
        onChange(value.slice(0, index) + value.slice(index + 1));
      } else if (index > 0) {
        onChange(value.slice(0, index - 1) + value.slice(index));
        refs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      refs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < length - 1) {
      refs.current[index + 1]?.focus();
    }
  };

  return (
    <div className="flex justify-between gap-2" role="group" aria-label={label}>
      {Array.from({ length }, (_, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          value={value[i] ?? ''}
          disabled={disabled}
          aria-label={`Digit ${i + 1} of ${length}`}
          onChange={(e) => put(i, e.target.value.slice(-1))}
          onKeyDown={(e) => onKey(i, e)}
          onPaste={onPaste}
          className="h-14 w-11 border border-[#2A2A2A] bg-[#0A0A0A] text-center font-mono text-xl text-white transition focus:border-[#FACC15] focus:outline-none disabled:opacity-50 sm:w-12"
        />
      ))}
    </div>
  );
}
