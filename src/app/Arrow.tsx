/** The one arrow used on links and signs. It points right unless a class turns it. */
export function Arrow({ down = false }: { down?: boolean }) {
  return (
    <svg className={down ? 'arrow arrow-down' : 'arrow'} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 12h15M13 5.5 19.5 12 13 18.5" />
    </svg>
  );
}
