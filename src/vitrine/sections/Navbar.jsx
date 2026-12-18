// Barre de navigation collante, effet verre ; la bordure et l'ombre apparaissent dès qu'on défile.
import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import LanguageSelector from '../../i18n/LanguageSelector';
import { CtaArrow } from './ui';
import { ANCHORS, buttonPrimary, container } from './theme';

export default function Navbar({ t, onLogin, onCreate, onJoin }) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  const links = [
    [t('landing.navFeatures'), ANCHORS.features],
    [t('landing.navField'), ANCHORS.field],
    [t('landing.navPricing'), ANCHORS.pricing],
    [t('landing.navSecurity'), ANCHORS.security],
  ];
  const close = () => setMenuOpen(false);
  const run = action => () => { close(); action(); };

  return (
    <header
      className={`sticky top-0 z-40 border-b bg-white/80 backdrop-blur-md transition-[border-color,box-shadow] duration-300 ${
        scrolled || menuOpen ? 'border-slate-200 shadow-[0_8px_24px_-20px_rgb(30_58_95/0.5)]' : 'border-transparent'
      }`}
    >
      <div className={`${container} flex h-16 items-center justify-between gap-4`}>
        <a href={ANCHORS.home} onClick={close} className="flex items-center gap-2.5" aria-label={`BÂTIR+ PRO, ${t('landing.navHome')}`}>
          <img src="/logo-off.png" alt="" className="h-9 w-9 shrink-0 object-contain" />
          <span className="text-base font-black tracking-tight text-brand">BÂTIR+ <span className="font-light text-steel">PRO</span></span>
        </a>

        <nav className="hidden items-center gap-7 md:flex" aria-label={t('landing.navLabel')}>
          {links.map(([label, href]) => (
            <a key={href} href={href} className="text-sm font-semibold text-slate-600 transition-colors hover:text-brand">{label}</a>
          ))}
        </nav>

        <div className="hidden items-center gap-1.5 md:flex">
          <LanguageSelector />
          <button type="button" onClick={onLogin} className="rounded-xl px-3 py-2 text-sm font-bold text-slate-700 transition-colors hover:text-brand">
            {t('landing.login')}
          </button>
          <button type="button" onClick={onCreate} className={`${buttonPrimary} min-h-10 px-4 py-2`}>
            {t('landing.start')} <CtaArrow />
          </button>
        </div>

        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-800 md:hidden"
          onClick={() => setMenuOpen(value => !value)}
          aria-label={menuOpen ? t('common.close') : t('nav.menu')}
          aria-expanded={menuOpen}
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {menuOpen && (
        <div className="max-h-[calc(100dvh-64px)] overflow-y-auto border-t border-slate-100 bg-white px-4 py-4 md:hidden">
          <nav className="mx-auto flex max-w-6xl flex-col gap-1" aria-label={t('landing.navLabel')}>
            {links.map(([label, href]) => (
              <a key={href} href={href} onClick={close} className="rounded-lg px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">{label}</a>
            ))}
            <div className="mt-2 border-t border-slate-100 pt-3">
              <LanguageSelector className="w-full justify-between px-3" />
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
              <button type="button" onClick={run(onLogin)} className="min-h-11 rounded-xl border border-slate-200 px-3 text-sm font-bold text-slate-800">
                {t('landing.login')}
              </button>
              <button type="button" onClick={run(onCreate)} className="min-h-11 rounded-xl bg-brand px-3 text-sm font-bold text-white">
                {t('landing.start')}
              </button>
              <button type="button" onClick={run(onJoin)} className="col-span-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 underline underline-offset-4">
                {t('landing.requestAccess')}
              </button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
