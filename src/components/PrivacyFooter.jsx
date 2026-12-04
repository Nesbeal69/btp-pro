import React, { useState } from 'react';
import { ShieldCheck, X, Lock, Server, UserCheck, Mail, FileText, Scale } from 'lucide-react';
import { useTranslation } from '../i18n/useTranslation';

export default function PrivacyFooter({ showLogo = false }) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('privacy');

  const openModalWithTab = (tab) => {
    setActiveTab(tab);
    setIsOpen(true);
  };

  const brandName = showLogo ? 'BÂTIR+ PRO' : 'Bâtir+ Pro';
  const tabMeta = {
    mentions: {
      title: t('footer.legalTitle', { brand: brandName }),
      icon: FileText,
    },
    privacy: {
      title: t('footer.privacyTitle', { brand: brandName }),
      icon: ShieldCheck,
    },
    cgu: {
      title: t('footer.termsTitle', { brand: brandName }),
      icon: Scale,
    },
  };

  const CurrentIcon = tabMeta[activeTab]?.icon || ShieldCheck;

  return (
    <>
      {/* Pied de page discret */}
      <footer className="w-full border-t border-slate-200 bg-slate-50 py-4 px-4 mt-auto">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            {showLogo ? (
              <img src="/logo-off.png" alt="Logo BÂTIR+ PRO" className="h-8 w-8 shrink-0 object-contain" />
            ) : (
              <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600" />
            )}
            <span>
              <strong>BÂTIR+ PRO</strong> — {t('footer.tagline')}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            <button
              type="button"
              onClick={() => openModalWithTab('mentions')}
              className="text-slate-600 hover:text-blue-600 underline underline-offset-2 font-medium transition-colors cursor-pointer"
            >
              {t('footer.legal')}
            </button>
            <button
              type="button"
              onClick={() => openModalWithTab('privacy')}
              className="text-slate-600 hover:text-blue-600 underline underline-offset-2 font-medium transition-colors cursor-pointer"
            >
              {t('footer.privacy')}
            </button>
            <button
              type="button"
              onClick={() => openModalWithTab('cgu')}
              className="text-slate-600 hover:text-blue-600 underline underline-offset-2 font-medium transition-colors cursor-pointer"
            >
              {t('footer.terms')}
            </button>
          </div>
        </div>
      </footer>

      {/* Fenêtre modale de consultation */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Informations légales ${brandName}`}
        >
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            {/* En-tête de la modale */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-blue-100 text-blue-700 rounded-lg">
                  <CurrentIcon className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900">
                    {tabMeta[activeTab].title}
                  </h2>
                  <p className="text-xs text-slate-500">{t('footer.version')}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-lg transition-colors cursor-pointer"
                aria-label={t('footer.close')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Barre d'onglets */}
            <div className="flex flex-wrap gap-1 px-6 pt-2.5 bg-slate-50/70 border-b border-slate-200">
              <button
                type="button"
                onClick={() => setActiveTab('mentions')}
                className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-t-lg transition-colors cursor-pointer ${
                  activeTab === 'mentions'
                    ? 'bg-white text-blue-700 border-t border-x border-slate-200 -mb-px'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t('footer.legal')}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('privacy')}
                className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-t-lg transition-colors cursor-pointer ${
                  activeTab === 'privacy'
                    ? 'bg-white text-blue-700 border-t border-x border-slate-200 -mb-px'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t('footer.privacy')}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('cgu')}
                className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-t-lg transition-colors cursor-pointer ${
                  activeTab === 'cgu'
                    ? 'bg-white text-blue-700 border-t border-x border-slate-200 -mb-px'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t('footer.terms')}
              </button>
            </div>

            {/* Contenu défilant */}
            <div className="p-6 overflow-y-auto space-y-6 text-sm text-slate-700 leading-relaxed">
              {activeTab === 'mentions' && (
                <div className="space-y-5">
                  <section className="space-y-2">
                    <h3 className="text-base font-semibold text-slate-900">
                      1. Édition et Administration
                    </h3>
                    <p>
                      L&apos;application web <strong>{brandName}</strong> est une solution numérique indépendante
                      dédiée à la coordination opérationnelle sur le terrain, au suivi des plannings et à la
                      gestion des réserves de chantier, actuellement en phase de déploiement et de structuration.
                    </p>
                    <p>
                      Contact officiel :{' '}
                      <a
                        href="mailto:contact@batirpluspro.com"
                        className="text-blue-600 font-medium hover:underline"
                      >
                        contact@batirpluspro.com
                      </a>
                      .
                    </p>
                  </section>

                  <section className="space-y-2 bg-slate-50 p-4 rounded-lg border border-slate-200">
                    <div className="flex items-center gap-2 text-slate-900 font-semibold text-base">
                      <Server className="w-4 h-4 text-blue-600" />
                      <h3>2. Hébergement et Infrastructures</h3>
                    </div>
                    <ul className="list-disc pl-5 space-y-1">
                      <li>
                        <strong>Interface web (Frontend) :</strong> Assurée par <strong>Vercel</strong>, garantissant le
                        chiffrement systématique des échanges (protocoles HTTPS / TLS).
                      </li>
                      <li>
                        <strong>Base de données et Authentification (Backend) :</strong> Assurées par{' '}
                        <strong>Google Firebase (Google Cloud)</strong>, offrant le chiffrement des données en transit
                        et au repos ainsi qu&apos;un cloisonnement strict des accès.
                      </li>
                    </ul>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-base font-semibold text-slate-900">
                      3. Propriété Intellectuelle
                    </h3>
                    <p>
                      La dénomination <strong>BÂTIR+ PRO</strong>, l&apos;identité visuelle, le logo, l&apos;interface,
                      les textes et les composants logiciels associés sont protégés au titre de la propriété
                      intellectuelle. Toute reproduction, extraction ou diffusion non autorisée est interdite.
                    </p>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-base font-semibold text-slate-900">
                      4. Disponibilité et Responsabilité
                    </h3>
                    <p>
                      L&apos;éditeur s&apos;efforce d&apos;assurer un accès fiable au service, tout en se réservant le
                      droit de faire évoluer les fonctionnalités, d&apos;effectuer des opérations de maintenance ou de
                      suspendre temporairement l&apos;accès.
                    </p>
                  </section>
                </div>
              )}

              {activeTab === 'privacy' && (
                <div className="space-y-6">
                  <p className="text-slate-600">
                    La présente Politique de Confidentialité informe les utilisateurs de l&apos;application web{' '}
                    <strong>{brandName}</strong> (ci-après « l&apos;Application ») sur la manière dont leurs données
                    personnelles sont collectées, traitées et protégées, conformément au Règlement (UE) 2016/679
                    (Règlement Général sur la Protection des Données, dit « RGPD ») et à la loi « Informatique et
                    Libertés ».
                  </p>

                  <section className="space-y-2">
                    <h3 className="text-base font-semibold text-slate-900">
                      1. Objet et Champ d&apos;Application
                    </h3>
                    <p>
                      <strong>{brandName}</strong> est une solution numérique indépendante dédiée à la coordination
                      opérationnelle sur le terrain, au suivi des plannings et à la gestion des réserves de chantier.
                      L&apos;accès à l&apos;Application est strictement réservé aux collaborateurs, compagnons et
                      intervenants habilités travaillant sur les chantiers concernés.
                    </p>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-base font-semibold text-slate-900">
                      2. Édition et Administration de l&apos;Application
                    </h3>
                    <ul className="list-disc pl-5 space-y-1">
                      <li>
                        <strong>Éditeur et Administrateur :</strong> L&apos;Application <strong>{brandName}</strong> est
                        une plateforme indépendante conçue, développée et administrée pour l&apos;optimisation de la
                        gestion de chantier.
                      </li>
                      <li>
                        <strong>Contact dédié :</strong> Pour toute question relative au fonctionnement de
                        l&apos;Application ou à la gestion des données, l&apos;administrateur est joignable à
                        l&apos;adresse :{' '}
                        <a
                          href="mailto:contact@batirpluspro.com"
                          className="text-blue-600 font-medium hover:underline"
                        >
                          contact@batirpluspro.com
                        </a>
                        .
                      </li>
                    </ul>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-base font-semibold text-slate-900">
                      3. Données Collectées et Finalités
                    </h3>
                    <p>
                      Conformément au principe de <strong>minimisation des données</strong>, seules les informations
                      strictement nécessaires à la bonne exécution des travaux et au suivi technique sont recueillies :
                    </p>
                    <ul className="list-disc pl-5 space-y-1">
                      <li>
                        <strong>Données d&apos;identification :</strong> Nom, prénom et adresse électronique
                        professionnelle nécessaires à la création et à la sécurisation du compte d&apos;accès.
                      </li>
                      <li>
                        <strong>Données opérationnelles de chantier :</strong> Numéros de lots ou d&apos;appartements,
                        noms de famille des occupants concernés par les interventions, et signalements de réserves
                        techniques.
                      </li>
                      <li>
                        <strong>Données sensibles :</strong> Aucune donnée à caractère personnel dite « sensible »
                        (origine, opinions, santé, etc.) n&apos;est collectée ni sollicitée via l&apos;Application.
                      </li>
                      <li>
                        <strong>Base légale :</strong> Le traitement repose sur l&apos;intérêt légitime d&apos;optimiser
                        la coordination opérationnelle des équipes et d&apos;assurer un suivi rigoureux des chantiers.
                      </li>
                    </ul>
                  </section>

                  <section className="space-y-2 bg-slate-50 p-4 rounded-lg border border-slate-200">
                    <div className="flex items-center gap-2 text-slate-900 font-semibold text-base">
                      <Server className="w-4 h-4 text-blue-600" />
                      <h3>4. Hébergement, Sécurité et Transferts</h3>
                    </div>
                    <p>
                      Pour garantir la confidentialité, l&apos;intégrité et la disponibilité des données,{' '}
                      <strong>{brandName}</strong> s&apos;appuie sur des prestataires Cloud répondant aux plus hauts
                      standards :
                    </p>
                    <ul className="list-disc pl-5 space-y-1">
                      <li>
                        <strong>Hébergement de l&apos;interface (Frontend) :</strong> Assuré par <strong>Vercel</strong>,
                        garantissant le chiffrement systématique des échanges (protocoles HTTPS / SSL).
                      </li>
                      <li>
                        <strong>Base de données et Authentification (Backend) :</strong> Assurées par{' '}
                        <strong>Google Firebase (Google Cloud)</strong>, offrant un chiffrement des données de pointe
                        (en transit et au repos) ainsi qu&apos;un cloisonnement strict par code projet unique.
                      </li>
                      <li>
                        <strong>Transferts internationaux :</strong> Lorsque des infrastructures ou sous-traitants
                        techniques interviennent hors de l&apos;Union européenne, ces transferts sont encadrés par des
                        mécanismes conformes au RGPD.
                      </li>
                    </ul>
                  </section>

                  <section className="space-y-2">
                    <div className="flex items-center gap-2 text-slate-900 font-semibold text-base">
                      <UserCheck className="w-4 h-4 text-emerald-600" />
                      <h3>5. Contrôle et Révocation des Accès</h3>
                    </div>
                    <ul className="list-disc pl-5 space-y-1">
                      <li>
                        <strong>Validation manuelle :</strong> Aucune inscription n&apos;est validée automatiquement.
                        Chaque demande de compte fait l&apos;objet d&apos;une vérification manuelle par
                        l&apos;administrateur.
                      </li>
                      <li>
                        <strong>Gestion des départs :</strong> Dès qu&apos;un compagnon ou un intervenant quitte un
                        chantier, son accès est immédiatement révoqué ou supprimé, lui retirant tout droit de
                        consultation.
                      </li>
                      <li>
                        <strong>Sécurité des sessions :</strong> Il est demandé à chaque utilisateur de fermer sa
                        session après utilisation sur le terrain.
                      </li>
                    </ul>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-base font-semibold text-slate-900">
                      6. Destinataires et Conservation des Données
                    </h3>
                    <ul className="list-disc pl-5 space-y-1">
                      <li>
                        <strong>Usage strictement interne :</strong> Les données sont exclusivement accessibles aux
                        utilisateurs habilités rattachés au chantier concerné.
                      </li>
                      <li>
                        <strong>Absence d&apos;exploitation commerciale :</strong> Aucune donnée personnelle n&apos;est
                        vendue, louée, échangée ou transmise à des tiers ou à des agences publicitaires.
                      </li>
                      <li>
                        <strong>Durée de conservation :</strong> Les données de chantier sont conservées pendant la
                        durée des travaux et de la levée des réserves, puis supprimées ou archivées de manière
                        sécurisée. Les comptes inactifs ou clôturés sont supprimés ou désactivés selon le même
                        principe.
                      </li>
                    </ul>
                  </section>

                  <section className="space-y-2">
                    <div className="flex items-center gap-2 text-slate-900 font-semibold text-base">
                      <Lock className="w-4 h-4 text-slate-700" />
                      <h3>7. Vos Droits Informatique et Libertés</h3>
                    </div>
                    <p>
                      Conformément à la loi « Informatique et Libertés » et au RGPD, vous disposez d&apos;un droit
                      d&apos;accès, de rectification, de limitation, d&apos;opposition, de portabilité et
                      d&apos;effacement concernant vos données personnelles.
                    </p>
                    <div className="flex items-center gap-2 pt-1 text-slate-800 font-medium">
                      <Mail className="w-4 h-4 text-blue-600" />
                      <span>
                        Exercer vos droits :{' '}
                        <a
                          href="mailto:contact@batirpluspro.com"
                          className="text-blue-600 hover:underline"
                        >
                          contact@batirpluspro.com
                        </a>
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Vous disposez également du droit d&apos;introduire une réclamation auprès de la CNIL
                      (www.cnil.fr).
                    </p>
                  </section>
                </div>
              )}

              {activeTab === 'cgu' && (
                <div className="space-y-5">
                  <section className="space-y-2">
                    <h3 className="text-base font-semibold text-slate-900">
                      1. Acceptation des CGU
                    </h3>
                    <p>
                      L&apos;accès et l&apos;utilisation de <strong>{brandName}</strong> impliquent l&apos;acceptation
                      pleine et entière des présentes Conditions Générales d&apos;Utilisation par tout utilisateur
                      disposant d&apos;un compte.
                    </p>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-base font-semibold text-slate-900">
                      2. Accès et Sécurité des Comptes
                    </h3>
                    <p>
                      L&apos;accès est réservé aux personnes autorisées. Chaque utilisateur doit garder ses
                      identifiants confidentiels, ne pas partager son compte et ne consulter que les chantiers ou
                      données relevant de son périmètre. Tout accès peut être suspendu ou supprimé en cas d&apos;usage
                      non conforme ou de fin d&apos;intervention.
                    </p>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-base font-semibold text-slate-900">
                      3. Bon Usage et Responsabilité
                    </h3>
                    <p>
                      L&apos;Application doit être utilisée de manière loyale, professionnelle et conforme aux règles de
                      sécurité et de confidentialité des chantiers. Chaque utilisateur demeure responsable de
                      l&apos;exactitude des informations, remarques ou réserves qu&apos;il saisit.
                    </p>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-base font-semibold text-slate-900">
                      4. Évolution du Service
                    </h3>
                    <p>
                      L&apos;Application peut évoluer à tout moment afin d&apos;améliorer la sécurité, la stabilité
                      ou les fonctionnalités opérationnelles.
                    </p>
                  </section>
                </div>
              )}
            </div>

            {/* Pied de la modale */}
            <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
              >
                J&apos;ai compris
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}