import { useRef, useState } from 'react';
import { portfolio } from '../content/portfolio';

/** Copies whatever text the element shows, for browsers that refuse the clipboard API. Leaves it selected on failure. */
function copySelection(element: HTMLElement | null) {
  const selection = window.getSelection();
  if (!element || !selection) return false;
  selection.selectAllChildren(element);
  const copied = document.execCommand('copy');
  if (copied) selection.removeAllRanges();
  return copied;
}

/** Give `address` to the element that shows the address, and put `message` in a live region that is already on the page. */
export function useEmailCopy() {
  const address = useRef<HTMLParagraphElement>(null);
  const [message, setMessage] = useState('');

  async function copy() {
    if (!portfolio.email) return;
    // Emptied first, so that copying twice is announced twice.
    setMessage('');
    let copied = true;
    try {
      await navigator.clipboard.writeText(portfolio.email);
    } catch {
      copied = copySelection(address.current);
    }
    setMessage(copied ? 'Email address copied.' : 'Your browser blocked the copy. The address is selected, so you can copy it yourself.');
  }

  return { address, message, copy };
}
