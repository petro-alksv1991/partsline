'use client';

import Link from 'next/link';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type RowActionsProps = React.ComponentProps<'div'>;

/** Wrapper for table row actions: keeps buttons on one line so the table scrolls instead of wrapping. */
export function RowActions({ children, className, ...props }: RowActionsProps) {
  return (
    <div
      className={cn('flex flex-nowrap items-center justify-end gap-2', className)}
      {...props}
    >
      {children}
    </div>
  );
}

type EditActionProps = {
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  children?: React.ReactNode;
  className?: string;
};

export function EditAction({
  href,
  onClick,
  disabled,
  children = 'Редагувати',
  className,
}: EditActionProps) {
  if (href) {
    return (
      <Link
        href={href}
        className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), className)}
      >
        {children}
      </Link>
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onClick}
      disabled={disabled}
      className={className}
    >
      {children}
    </Button>
  );
}

type DeleteActionProps = {
  onClick?: () => void;
  disabled?: boolean;
  children?: React.ReactNode;
  className?: string;
};

export function DeleteAction({
  onClick,
  disabled,
  children = 'Видалити',
  className,
}: DeleteActionProps) {
  return (
    <Button
      type="button"
      variant="destructive"
      size="sm"
      onClick={onClick}
      disabled={disabled}
      className={className}
    >
      {children}
    </Button>
  );
}
