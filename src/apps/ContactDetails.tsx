import { Arrow } from '../app/Arrow';
import { portfolio } from '../content/portfolio';
import { useEmailCopy } from './useEmailCopy';

/** The address may break before the @ and nowhere else, so it never ends in a stray "com". */
export function EmailAddress({ email }: { email: string }) {
  const at = email.lastIndexOf('@');
  return <>{email.slice(0, at)}<wbr />{email.slice(at)}</>;
}

export function ContactDetails() {
  const { address, message, copy } = useEmailCopy();
  const { email, links } = portfolio;
  if (!email && !links.length) return <p className="muted">Contact details are currently unavailable.</p>;

  return (
    <div className="contact">
      {email && (
        <div className="contact-plate contact-email">
          <div className="contact-head">
            <p className="contact-label">Email</p>
            <p className="contact-message" aria-live="polite">{message}</p>
          </div>
          <p ref={address} className="contact-address"><EmailAddress email={email} /></p>
          <div className="contact-actions">
            <button type="button" className="contact-copy" onClick={() => { void copy(); }}>Copy address</button>
            <a className="contact-write" href={`mailto:${email}`}>Write an email</a>
          </div>
        </div>
      )}
      <ul className="contact-links">
        {links.map(({ href, label }) => (
          <li key={href}>
            <a className="contact-plate" href={href} target="_blank" rel="noopener noreferrer">
              <span className="contact-name">{label}<Arrow /></span>
              <span className="contact-label">{href.replace(/^https:\/\/(www\.)?|\/$/g, '')}</span>
              <span className="visually-hidden"> (opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
