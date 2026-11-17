'use client'

/** Interruptor liga/desliga acessível (role="switch"). */
export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  /** Nome acessível, lido por leitores de tela. */
  label: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`sf-switch ${checked ? 'on' : ''}`}
      onClick={(e) => { e.preventDefault(); onChange(!checked) }}
    >
      <span />
    </button>
  )
}
