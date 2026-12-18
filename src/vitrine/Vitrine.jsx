// Page vitrine (non connecté). Interface inchangée pour App.jsx : onOpenAuth(mode, registrationType)
// ouvre /login en mode « login » ou « register » (type « create » ou « join »).
// Sections : src/vitrine/sections/ ; textes : src/vitrine/landingTranslations.js (namespace « landing »).
import { useTranslation } from '../i18n/useTranslation';
import Navbar from './sections/Navbar';
import Hero from './sections/Hero';
import TrustBar from './sections/TrustBar';
import Modules from './sections/Modules';
import RolesSection from './sections/RolesSection';
import CtaBand from './sections/CtaBand';
import FieldFlow from './sections/FieldFlow';
import Pricing from './sections/Pricing';
import Security from './sections/Security';
import Footer from './sections/Footer';
import { useReveal } from './sections/theme';

export default function Vitrine({ onOpenAuth }) {
  const { t } = useTranslation();
  const rootRef = useReveal();

  const actions = {
    onLogin: () => onOpenAuth('login'),
    onCreate: () => onOpenAuth('register', 'create'),
    onJoin: () => onOpenAuth('register', 'join'),
  };

  return (
    <div ref={rootRef} className="min-h-screen overflow-x-clip bg-white text-slate-900">
      <Navbar t={t} {...actions} />
      <main>
        <Hero t={t} onCreate={actions.onCreate} onJoin={actions.onJoin} />
        <TrustBar t={t} />
        <Modules t={t} />
        <RolesSection t={t} />
        <CtaBand t={t} onCreate={actions.onCreate} />
        <FieldFlow t={t} />
        <Pricing t={t} onCreate={actions.onCreate} />
        <Security t={t} />
      </main>
      <Footer t={t} {...actions} />
    </div>
  );
}
