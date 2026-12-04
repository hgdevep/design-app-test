import type { ButtonHTMLAttributes } from 'react'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost'; size?: 'sm' | 'md' }

export function Button({ variant = 'primary', size = 'md', className = '', ...props }: ButtonProps) {
  const base = `${size === 'sm' ? 'rounded-lg px-2.5 py-1 text-xs' : 'rounded-xl px-4 py-2.5 text-sm'} font-semibold transition focus:outline-none focus:ring-2 focus:ring-creative-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40`
  const styles = variant === 'primary'
    ? 'bg-ink text-paper hover:bg-ink/80 disabled:hover:bg-ink'
    : variant === 'secondary'
      ? 'border border-ink/30 bg-paper text-ink hover:bg-ink/5 disabled:hover:bg-paper'
      : 'text-ink hover:bg-neutral'
  return <button className={`${base} ${styles} ${className}`} {...props} />
}
