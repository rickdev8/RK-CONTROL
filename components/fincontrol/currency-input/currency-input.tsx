'use client'

import { useState } from 'react'
import './currency-input.css'

type CurrencyInputProps = {
  id: string
  name: string
  className?: string
  defaultValue?: number
  value?: string
  placeholder?: string
  required?: boolean
  onValueChange?: (value: string) => void
}

export function parseCurrencyValue(value: string) {
  const cleaned = value.trim().replace(/[^\d,.-]/g, '')
  if (!cleaned) return null
  const normalized = cleaned.includes(',')
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : cleaned
  const amount = Number(normalized)
  return Number.isFinite(amount) ? amount : null
}

function formatCurrencyValue(value: number) {
  return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
}

export function CurrencyInput({ id, name, className, defaultValue, value, placeholder = '0,00', required, onValueChange }: CurrencyInputProps) {
  const [internalValue, setInternalValue] = useState(defaultValue === undefined ? '' : formatCurrencyValue(defaultValue))
  const displayValue = value === undefined ? internalValue : value
  const numericValue = parseCurrencyValue(displayValue)

  function updateValue(nextValue: string) {
    const sanitizedValue = nextValue.replace(/[^\d,.-]/g, '')
    if (value === undefined) setInternalValue(sanitizedValue)
    onValueChange?.(sanitizedValue)
  }

  function formatOnBlur() {
    const formattedValue = numericValue === null ? '' : formatCurrencyValue(numericValue)
    if (value === undefined) setInternalValue(formattedValue)
    onValueChange?.(formattedValue)
  }

  return <div className={`currency-input ${className ?? ''}`}><span aria-hidden="true">R$</span><input id={id} type="text" inputMode="decimal" autoComplete="off" placeholder={placeholder} value={displayValue} onChange={(event) => updateValue(event.target.value)} onBlur={formatOnBlur} required={required} /><input type="hidden" name={name} value={numericValue === null ? '' : numericValue.toFixed(2)} /></div>
}
