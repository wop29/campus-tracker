'use client';
import type { ReactNode } from 'react';
import { useT } from '@/components/lang';

/**
 * A fixed piece of interface text in the student's language. Written as <T>{"Save draft"}</T> so the English stays
 * readable in the code; the English is the key into the Bahasa list from the copy sheet. Anything that is not a
 * string (a number, an element, nothing) is shown as it is, and text with no Bahasa line yet stays in English.
 */
export function T({ children }: { children?: ReactNode }) {
  const t = useT();
  return <>{typeof children === 'string' ? t(children) : children}</>;
}
