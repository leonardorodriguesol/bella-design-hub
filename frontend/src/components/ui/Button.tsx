import type { ComponentProps } from 'react'
import { Link } from 'react-router-dom'

import { buttonClasses, type ButtonVariant } from './buttonClasses'

type Variant = { variant?: ButtonVariant }

export const Button = ({ variant = 'primary', className = '', ...props }: ComponentProps<'button'> & Variant) => (
  <button type="button" className={`${buttonClasses(variant)} ${className}`} {...props} />
)

export const ButtonLink = ({ variant = 'primary', className = '', ...props }: ComponentProps<typeof Link> & Variant) => (
  <Link className={`${buttonClasses(variant)} ${className}`} {...props} />
)
