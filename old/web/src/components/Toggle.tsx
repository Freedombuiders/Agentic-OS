import { Switch } from './ui/switch';

export interface ToggleProps {
  on: boolean;
  onChange: () => void;
  disabled?: boolean;
  size?: 'sm' | 'md';
  ariaLabel?: string;
}

export function Toggle({ on, onChange, disabled, size = 'md', ariaLabel }: ToggleProps) {
  return (
    <Switch
      type="button"
      checked={on}
      aria-label={ariaLabel}
      disabled={disabled}
      size={size === 'sm' ? 'sm' : 'default'}
      onCheckedChange={onChange}
    />
  );
}
