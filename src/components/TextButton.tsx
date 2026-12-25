import type { ButtonHTMLAttributes } from 'react';

/** Props for {@link TextButton}: a native button plus a tone. */
interface TextButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** `danger` is for actions that leave or destroy something. */
  tone?: 'default' | 'danger';
}

/**
 * A borderless button that reads as text: for secondary actions beside content (Copy code, Change,
 * Leave room) where a boxed {@link Button} would add clutter. It underlines on hover and focus.
 * @param props Native button props plus `tone`.
 */
export function TextButton({ tone = 'default', className = '', type = 'button', ...rest }: TextButtonProps) {
  const color = tone === 'danger' ? 'text-blood hover:text-bone' : 'text-bone hover:text-hazard';
  return (
    <button
      type={type}
      className={`cursor-pointer font-stat text-base font-extrabold uppercase tracking-wide underline-offset-4 hover:underline focus-visible:underline disabled:cursor-default disabled:opacity-50 ${color} ${className}`}
      {...rest}
    />
  );
}
