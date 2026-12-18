// Pied de page : Produit, Entreprise, Légal, Contact. Les liens légaux ouvrent la fenêtre de
// PrivacyFooter, monté juste en dessous sans sa barre (showBar={false}).
import { ArrowUpRight, Mail } from 'lucide-react';
import PrivacyFooter from '../../components/PrivacyFooter';
import { LEGAL_TABS, openLegalDocument } from '../../components/legalDocuments';
import { ANCHORS, CONTACT_EMAIL, container } from './theme';

const LEGAL_LABELS = { mentions: 'footer.legal', privacy: 'footer.privacy', cgu: 'footer.terms' };
const CURRENT_YEAR = new Date().getFullYear();
const linkClass = 'text-sm text-slate-600 transition-colors hover:text-brand';

function Column({ title, children }) {
  return (
    <div>
      <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">{title}</h3>
      <ul className="mt-4 space-y-2.5">{children}</ul>
    </div>
  );
}

export default function Footer({ t, onLogin, onCreate, onJoin }) {
  return (
    <>
      <footer className="border-t border-slate-200 bg-white">
        <div className={`${container} grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1.3fr]`}>
          <div className="sm:col-span-2 lg:col-span-1">
            <div className="flex items-center gap-2.5">
              <img src="/logo-off.png" alt="" className="h-9 w-9 object-contain" />
              <span className="text-base font-black tracking-tight text-brand">BÂTIR+ <span className="font-light text-steel">PRO</span></span>
            </div>
            <p className="mt-3 max-w-xs text-sm leading-6 text-slate-600">{t('landing.footerTagline')}</p>
          </div>

          <Column title={t('landing.footerProduct')}>
            <li><a href={ANCHORS.features} className={linkClass}>{t('landing.navFeatures')}</a></li>
            <li><a href={ANCHORS.field} className={linkClass}>{t('landing.navField')}</a></li>
            <li><a href={ANCHORS.pricing} className={linkClass}>{t('landing.navPricing')}</a></li>
            <li><a href={ANCHORS.security} className={linkClass}>{t('landing.navSecurity')}</a></li>
          </Column>

          <Column title={t('landing.footerCompany')}>
            <li><button type="button" onClick={onCreate} className={linkClass}>{t('landing.start')}</button></li>
            <li><button type="button" onClick={onJoin} className={linkClass}>{t('landing.requestAccess')}</button></li>
            <li><button type="button" onClick={onLogin} className={linkClass}>{t('landing.login')}</button></li>
          </Column>

          <Column title={t('landing.footerLegal')}>
            {LEGAL_TABS.map(tab => (
              <li key={tab}><button type="button" onClick={() => openLegalDocument(tab)} className={linkClass}>{t(LEGAL_LABELS[tab])}</button></li>
            ))}
          </Column>

          <Column title={t('landing.footerContact')}>
            <li className="text-sm leading-6 text-slate-600">{t('landing.footerContactText')}</li>
            <li>
              <a href={`mailto:${CONTACT_EMAIL}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-brand-hover">
                <Mail size={15} aria-hidden="true" /> {CONTACT_EMAIL} <ArrowUpRight size={13} aria-hidden="true" />
              </a>
            </li>
          </Column>
        </div>
        <div className="border-t border-slate-100">
          <p className={`${container} py-4 text-xs text-slate-500`}>{t('landing.copyright', { year: CURRENT_YEAR })}</p>
        </div>
      </footer>
      <PrivacyFooter showLogo showBar={false} />
    </>
  );
}
