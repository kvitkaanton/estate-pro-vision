import { useState } from 'react';
import { useApp } from '../lib/context';
import { Icon } from './Icons';

export function EnquiryModal({ unit, building, onClose }: { unit?: string; building?: string; onClose: () => void }) {
  const { project, unitById, byId, typeById, fmt, kiosk } = useApp();
  const [state, setState] = useState<'form' | 'sending' | 'done' | 'error'>('form');
  const [form, setForm] = useState({ name: '', email: '', phone: '', message: '', consent: false });
  const u = unit ? unitById.get(unit) : undefined;
  const b = byId.get(u?.building ?? building ?? '');
  const subject = u ? `${b?.kind === 'villa' ? b.name : `Home ${u.id}`} · ${typeById.get(u.type)?.label ?? u.type} · ${fmt.price(u.price)}` : b ? `${b.name} · registration of interest` : project.name;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { project: project.id, unit: u?.id ?? null, building: b?.id ?? null, subject, ...form, source: kiosk ? 'sales-gallery' : 'web', sentAt: new Date().toISOString() };
    const mode = project.enquiry.mode;
    if (mode === 'demo') {
      setState('done');
      return;
    }
    if (mode === 'mailto' && project.enquiry.to) {
      const body = `${subject}\n\nName: ${form.name}\nEmail: ${form.email}\nPhone: ${form.phone}\n\n${form.message}`;
      window.location.href = `mailto:${project.enquiry.to}?subject=${encodeURIComponent(`${project.name}: ${subject}`)}&body=${encodeURIComponent(body)}`;
      setState('done');
      return;
    }
    if (mode === 'webhook' && project.enquiry.url) {
      setState('sending');
      try {
        const r = await fetch(project.enquiry.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        setState(r.ok ? 'done' : 'error');
      } catch {
        setState('error');
      }
    }
  };

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value });

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-label="Enquiry" onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <div>
            <div className="eyebrow">{project.name}</div>
            <h2>{state === 'done' ? 'Thank you' : 'Enquire'}</h2>
          </div>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <Icon name="close" />
          </button>
        </header>
        {state === 'done' ? (
          <div className="modal-body">
            <p>Our sales team will contact you shortly about {subject}.</p>
            {project.enquiry.mode === 'demo' && <p className="muted small">Demo project: this enquiry was not sent anywhere.</p>}
            <button className="btn btn-primary" onClick={onClose}>
              Done
            </button>
          </div>
        ) : (
          <form className="modal-body" onSubmit={submit}>
            <p className="muted small">{subject}</p>
            <label>
              <span className="field-label">Full name</span>
              <input required value={form.name} onChange={set('name')} autoComplete="name" />
            </label>
            <div className="field-grid">
              <label>
                <span className="field-label">Email</span>
                <input required type="email" value={form.email} onChange={set('email')} autoComplete="email" />
              </label>
              <label>
                <span className="field-label">Phone</span>
                <input type="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" />
              </label>
            </div>
            <label>
              <span className="field-label">Message (optional)</span>
              <textarea rows={3} value={form.message} onChange={set('message')} />
            </label>
            <label className="check">
              <input type="checkbox" required checked={form.consent} onChange={set('consent')} />
              <span>I agree to be contacted about {project.name}.</span>
            </label>
            {state === 'error' && <p className="error">Sorry, the enquiry could not be sent. Please try again.</p>}
            <button className="btn btn-primary btn-block" disabled={state === 'sending'}>
              {state === 'sending' ? 'Sending…' : 'Send enquiry'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
