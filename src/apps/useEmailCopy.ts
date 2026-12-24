import { useEffect, useRef, useState } from 'react';
import { portfolio } from '../content/portfolio';

const COPIED_MS = 4000;
const messages = {
  idle: '',
  copied: 'Email address copied.',
  refused: 'Your browser blocked the copy. The address is selected, so you can copy it yourself.',
};

/** Copies whatever text the element shows, for browsers that refuse the clipboard API. Leaves it selected on failure. */
function copySelection(element: HTMLElement | null) {
  const selection = window.getSelection();
  if (!element || !selection) return false;
  selection.selectAllChildren(element);
  const copied = document.execCommand('copy');
  if (copied) selection.removeAllRanges();
  return copied;
}

/**
 * Give `address` to the element that holds the address, and put `message` in a live region. Both have to be on the page
 * before the copy, though they may be visually hidden. A confirmation clears itself; a refusal stays, because it asks for something.
 */
export function useEmailCopy() {
  const address = useRef<HTMLParagraphElement>(null);
  const [result, setResult] = useState<keyof typeof messages>('idle');

  useEffect(() => {
    if (result !== 'copied') return;
    const timer = window.setTimeout(() => setResult('idle'), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [result]);

  async function copy() {
    if (!portfolio.email) return;
    // Emptied first, so that copying twice is announced twice.
    setResult('idle');
    let copied = true;
    try {
      await navigator.clipboard.writeText(portfolio.email);
    } catch {
      copied = copySelection(address.current);
    }
    setResult(copied ? 'copied' : 'refused');
  }

  return { address, result, message: messages[result], copy };
}
