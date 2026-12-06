import { cva } from 'class-variance-authority';

export const badgeVariants = cva(
  'inline-flex items-center justify-center rounded-full border px-2.5 py-0.5 text-caption font-semibold w-fit whitespace-nowrap shrink-0 [&>svg]:size-3 gap-1 [&>svg]:pointer-events-none transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-brand-primary-light text-brand-primary-hover',
        secondary: 'border-transparent bg-secondary text-secondary-foreground',
        success: 'border-transparent bg-semantic-success/12 text-semantic-success-foreground',
        warning: 'border-transparent bg-semantic-warning/15 text-semantic-warning-foreground',
        destructive: 'border-transparent bg-semantic-danger/12 text-semantic-danger-foreground',
        outline: 'border-border text-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);
