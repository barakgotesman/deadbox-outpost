import type { ButtonHTMLAttributes } from 'react';

/** Visual weight of a {@link Button}. */
type ButtonVariant = 'primary' | 'secondary' | 'quiet';

/** Props for {@link Button}: a native button plus a variant. */
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** `primary` is the one dominant action on a screen; `secondary` the others; `quiet` low-emphasis. */
  variant?: ButtonVariant;
}

const BASE =
  'relative inline-flex items-center justify-center gap-2 whitespace-nowrap border-[3px] border-black font-display uppercase tracking-wide select-none ' +
  'transition-[transform,box-shadow,background-color] duration-100 ease-out ' +
  'active:translate-y-[3px] active:shadow-crate-in disabled:cursor-not-allowed disabled:translate-y-0 disabled:border-ink-700 ' +
  'disabled:bg-ink-800 disabled:text-bone-dim disabled:shadow-none';

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-hazard text-ink-950 shadow-crate-lg px-10 py-3 text-xl hover:bg-[#ffd750] focus-visible:outline-bone short:px-7 short:py-2 short:text-base',
  secondary:
    'bg-ink-900 text-bone shadow-crate border-ink-700 px-6 py-2 text-base hover:bg-ink-800 hover:border-hazard short:px-4 short:py-1.5 short:text-sm',
  quiet: 'border-transparent bg-ink-950/70 text-bone px-4 py-1.5 text-sm shadow-none hover:text-hazard active:translate-y-0',
};

/**
 * The app's one button: square, thick-bordered, with a hard shadow that collapses when pressed.
 * @param props Native button props plus `variant`.
 */
export function Button({ variant = 'secondary', className = '', type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={`${BASE} ${VARIANTS[variant]} ${className}`} {...rest} />;
}
