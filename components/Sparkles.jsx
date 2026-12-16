import { twMerge } from 'tailwind-merge';

// ⊹ ࣪ ˖ .  — the combining dot (U+08EA) stays glued to its leading space
const PARTS = ['⊹', ' ࣪', ' ˖', ' .'];

export default function Sparkles({ className }) {
  return (
    <span aria-hidden="true" className={twMerge('sparkles select-none', className)}>
      {PARTS.map((part, i) => (
        <span key={i} style={{ animationDelay: `${i * 0.45}s` }}>
          {part}
        </span>
      ))}
    </span>
  );
}
