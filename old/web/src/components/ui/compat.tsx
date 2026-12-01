import * as React from 'react';

/** Official React 19 shadcn source passes refs in props. Preact 10 requires forwardRef. */
export function withRef<P>(component: (props: P) => React.ReactNode) {
  const forwarded = React.forwardRef<any, P>((props, ref) => component({ ...props, ref } as P));
  forwarded.displayName = component.name.replace(/Impl$/, '');
  return forwarded;
}
