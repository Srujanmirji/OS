import { useEffect, useRef } from 'react';

export function GuestDesktop({ exit }: { exit: () => void }) {
  const exitButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { exitButton.current?.focus({ preventScroll: true }); }, []);

  return (
    <section className="guest-desktop" aria-labelledby="guest-title">
      <header>
        <h3 id="guest-title">SRUJAN OS</h3>
        <button ref={exitButton} className="studio-button" type="button" onClick={exit}>Exit to studio</button>
      </header>
      <nav aria-label="Guest desktop apps">
        <a className="text-action" href="/projects">Projects</a>
        <a className="text-action" href="/resume">Resume</a>
        <a className="text-action" href="/contact">Contact</a>
      </nav>
    </section>
  );
}
