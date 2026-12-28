import { Check, Circle } from 'lucide-react';

export interface PasswordStrengthResult {
  score: number;
  label: 'Weak' | 'Fair' | 'Good' | 'Strong';
  checks: {
    length: boolean;
    letter: boolean;
    uppercase: boolean;
    number: boolean;
    special: boolean;
  };
  isAcceptable: boolean;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks = {
    length: password.length >= 8,
    letter: /[A-Za-z]/.test(password),
    uppercase: /[A-Z]/.test(password),
    number: /\d/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  };

  const score = [
    checks.length,
    /[a-z]/.test(password) && checks.uppercase,
    checks.number,
    checks.special || password.length >= 12,
  ].filter(Boolean).length;

  const label: PasswordStrengthResult['label'] =
    score <= 1 ? 'Weak' : score === 2 ? 'Fair' : score === 3 ? 'Good' : 'Strong';

  return {
    score,
    label,
    checks,
    isAcceptable: checks.length && checks.letter && checks.number,
  };
}

export function PasswordStrengthMeter({ password }: { password: string }) {
  if (!password) return null;

  const { score, label, checks } = evaluatePasswordStrength(password);

  const barColors = [
    'bg-[#A34B45]',
    'bg-[#9E6E2E]',
    'bg-[#A98555]',
    'bg-[#3D6B4F]',
  ];
  const labelColors: Record<typeof label, string> = {
    Weak: 'text-[#A34B45]',
    Fair: 'text-[#9E6E2E]',
    Good: 'text-[#A98555]',
    Strong: 'text-[#3D6B4F]',
  };

  return (
    <div className="mt-2 rounded-[10px] border border-[#E9E3D9] bg-[#F6F4EF] p-3">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-[#77736C]">Password strength</span>
        <span className={`font-semibold ${labelColors[label]}`}>{label}</span>
      </div>
      <div className="mt-1.5 grid grid-cols-4 gap-1.5">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className={`h-1.5 rounded-full transition-colors ${
              idx < score ? barColors[Math.max(0, score - 1)] : 'bg-[#EFECE5]'
            }`}
          />
        ))}
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[11px]">
        {[
          { ok: checks.length, text: '8+ characters' },
          { ok: checks.number, text: 'At least 1 number' },
          { ok: checks.uppercase, text: 'Uppercase letter' },
          { ok: checks.special, text: 'Special character' },
        ].map((item) => (
          <div
            key={item.text}
            className={`flex items-center gap-1.5 ${item.ok ? 'text-[#3D6B4F]' : 'text-[#77736C]'}`}
          >
            {item.ok ? (
              <Check className="h-3 w-3 shrink-0 stroke-[2.2]" />
            ) : (
              <Circle className="h-2.5 w-2.5 shrink-0 opacity-50" />
            )}
            <span>{item.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
