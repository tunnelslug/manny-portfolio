import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { contactEmail } from '../content/portfolio';
import { audit } from '../lib/audit';

/* Clipboard API first; the hidden-textarea path covers older browsers
   and contexts where the API is blocked. */
async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      /* fall through to the textarea path */
    }
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

/* Beside "Get in Touch": mailto is a dead click on a work laptop with no
   mail client, so the address can also be copied. Icon flips to a check
   for a moment; a polite status line says what happened. */
const CopyEmailButton = () => {
  const [state, setState] = useState('idle'); // idle | copied | failed
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const onClick = async () => {
    const ok = await copyText(contactEmail);
    setState(ok ? 'copied' : 'failed');
    if (ok) audit('contact.copied', contactEmail);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 1600);
  };

  const status =
    state === 'copied' ? `Copied ${contactEmail}` :
    state === 'failed' ? `Could not copy. The address is ${contactEmail}` : '';

  return (
    <>
      <button
        type="button"
        className={state === 'copied' ? 'copy-email is-copied' : 'copy-email'}
        onClick={onClick}
        aria-label="Copy email address"
        title={`Copy ${contactEmail}`}
      >
        {state === 'copied'
          ? <Check size={16} strokeWidth={2} aria-hidden="true" />
          : <Copy size={16} strokeWidth={2} aria-hidden="true" />}
      </button>
      <span className="sr-only" role="status">{status}</span>
    </>
  );
};

export default CopyEmailButton;
