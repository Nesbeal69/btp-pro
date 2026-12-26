import React, { Fragment, useEffect, useState } from 'react';
import { ShieldCheck, X, Lock, Server, UserCheck, Mail, FileText, Scale, Database, Cookie, Clock } from 'lucide-react';
import { useTranslation } from '../i18n/useTranslation';
import { BILLING_PLANS, PAYMENT_GRACE_DAYS, PROJECT_CHOICE_DAYS } from '../utils/billingPlans';
import { LEGAL_TABS, OPEN_LEGAL_EVENT } from './legalDocuments';
import { LEGAL_IDENTITY, OWNER_PLACEHOLDER } from '../legalIdentity';
import { formatSiret } from '../utils/companyProfile';

const CONTACT_EMAIL = 'contact@batirpluspro.com';
const storageGo = plan => `${plan.maxStorageBytes / 1024 ** 3}\u00a0Go`;

function MailLink() {
  return (
    <a href={`mailto:${CONTACT_EMAIL}`} className="text-blue-600 font-medium hover:underline">
      {CONTACT_EMAIL}
    </a>
  );
}

function Section({ title, icon: Icon, highlighted = false, children }) {
  return (
    <section className={`space-y-2 ${highlighted ? 'bg-slate-50 p-4 rounded-lg border border-slate-200' : ''}`}>
      <div className="flex items-center gap-2 text-slate-900">
        {Icon && <Icon className="w-4 h-4 shrink-0 text-blue-600" />}
        <h3 className="text-base font-semibold">{title}</h3>
      </div>
      {children}
    </section>
  );
}

// `inApp` : pied de page de l'application connectée, sur toute la largeur et sans pictogramme.
// `slim` : pied de page fin de l'écran de connexion, avec cadenas et liens séparés par des points.
export default function PrivacyFooter({ showLogo = false, inApp = false, slim = false }) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('privacy');

  const openModalWithTab = (tab) => {
    setActiveTab(tab);
    setIsOpen(true);
  };

  useEffect(() => {
    const handleOpen = event => {
      const tab = LEGAL_TABS.includes(event.detail) ? event.detail : 'privacy';
      setActiveTab(tab);
      setIsOpen(true);
    };
    window.addEventListener(OPEN_LEGAL_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_LEGAL_EVENT, handleOpen);
  }, []);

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

  const wide = inApp || slim;
  const CurrentIcon = tabMeta[activeTab]?.icon || ShieldCheck;
  const tabClass = tab => `px-3.5 py-2 text-xs sm:text-sm font-medium rounded-t-lg transition-colors cursor-pointer ${
    activeTab === tab
      ? 'bg-white text-blue-700 border-t border-x border-slate-200 -mb-px'
      : 'text-slate-600 hover:text-slate-900'
  }`;

  return (
    <>
      {/* Pied de page discret */}
      <footer className={`w-full border-t border-slate-200 bg-slate-50 mt-auto ${inApp ? 'px-4 py-3.5 lg:px-6' : slim ? 'px-4 py-2 sm:px-8' : 'py-4 px-4'}`}>
        <div className={`flex flex-col sm:flex-row items-center justify-between gap-2 text-xs ${wide ? 'text-slate-600' : 'max-w-5xl mx-auto text-slate-500'}`}>
          <div className="flex items-center gap-2">
            {showLogo ? (
              <img src="/logo-128.png" alt="Logo BÂTIR+ PRO" className="h-8 w-8 shrink-0 object-contain" />
            ) : slim ? (
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : !inApp && (
              <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600" />
            )}
            <span>
              {slim ? 'BÂTIR+ PRO' : <strong>BÂTIR+ PRO</strong>} — {t('footer.tagline')}
            </span>
          </div>

          <div className={`flex flex-wrap items-center justify-center gap-y-1 ${slim ? 'gap-x-2' : 'gap-x-4'}`}>
            {LEGAL_TABS.map((tab, index) => (
              <Fragment key={tab}>
                {slim && index > 0 && <span aria-hidden="true">•</span>}
                <button
                  type="button"
                  onClick={() => openModalWithTab(tab)}
                  className={`text-slate-600 hover:text-blue-600 underline-offset-2 font-medium transition-colors cursor-pointer ${wide ? 'min-h-10 hover:underline sm:min-h-0' : 'underline'}`}
                >
                  {t(tab === 'mentions' ? 'footer.legal' : tab === 'privacy' ? 'footer.privacy' : 'footer.terms')}
                </button>
              </Fragment>
            ))}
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
              <button type="button" onClick={() => setActiveTab('mentions')} className={tabClass('mentions')}>
                {t('footer.legal')}
              </button>
              <button type="button" onClick={() => setActiveTab('privacy')} className={tabClass('privacy')}>
                {t('footer.privacy')}
              </button>
              <button type="button" onClick={() => setActiveTab('cgu')} className={tabClass('cgu')}>
                {t('footer.terms')}
              </button>
            </div>

            {/* Contenu défilant */}
            <div className="p-6 overflow-y-auto space-y-6 text-sm text-slate-700 leading-relaxed">
              {activeTab === 'mentions' && (
                <div className="space-y-5">
                  <Section title="1. Éditeur" icon={FileText}>
                    <ul className="space-y-1">
                      <li>Le site et l&apos;application <strong>BÂTIR+ PRO</strong> sont édités par <strong>BÂTIR+ PRO</strong>.</li>
                      <li>Adresse : Allée de Lisbonne, 84300 Cavaillon, France.</li>
                      <li>Statut : {LEGAL_IDENTITY.status}.</li>
                      <li>Exploitant et directeur de la publication : {LEGAL_IDENTITY.owner || OWNER_PLACEHOLDER}</li>
                      <li>SIRET : {LEGAL_IDENTITY.siret ? formatSiret(LEGAL_IDENTITY.siret) : 'en cours d’attribution'}.</li>
                      <li>Contact : <MailLink /></li>
                    </ul>
                  </Section>

                  <Section title="2. Hébergement" icon={Server} highlighted>
                    <ul className="list-disc pl-5 space-y-1">
                      <li>
                        <strong>Site et interface :</strong> Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723,
                        États-Unis.
                      </li>
                      <li>
                        <strong>Base de données, authentification, fonctions serveur et notifications :</strong> Google
                        Firebase, fourni par Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irlande.
                        La base de données et les fonctions serveur de l&apos;application sont situées en France
                        (région Google Cloud de Paris, europe-west9).
                      </li>
                    </ul>
                  </Section>

                  <Section title="3. Propriété intellectuelle" icon={Scale}>
                    <p>
                      La dénomination <strong>BÂTIR+ PRO</strong>, l&apos;identité visuelle, le logo, l&apos;interface,
                      les textes et les composants logiciels associés sont protégés au titre de la propriété
                      intellectuelle. Toute reproduction, extraction ou diffusion non autorisée est interdite.
                    </p>
                  </Section>

                  <Section title="4. Disponibilité" icon={Clock}>
                    <p>
                      L&apos;éditeur s&apos;efforce d&apos;assurer un accès fiable au service, tout en se réservant le
                      droit de faire évoluer les fonctionnalités, d&apos;effectuer des opérations de maintenance ou de
                      suspendre temporairement l&apos;accès.
                    </p>
                  </Section>
                </div>
              )}

              {activeTab === 'privacy' && (
                <div className="space-y-6">
                  <p className="text-slate-600">
                    Cette politique explique quelles données <strong>{brandName}</strong> traite, pourquoi, et comment
                    exercer vos droits, conformément au Règlement général sur la protection des données (RGPD) et à la
                    loi « Informatique et Libertés ».
                  </p>

                  <Section title="1. Qui est responsable de vos données ?" icon={UserCheck}>
                    <p>
                      Pour la création et la gestion de votre compte, ainsi que pour la page de présentation, le
                      responsable est <strong>BÂTIR+ PRO</strong> (voir les mentions légales).
                    </p>
                    <p>
                      Pour les données de chantier (planning, pointage, absences, réclamations, quitus, causeries
                      sécurité, tchat), le responsable est <strong>l&apos;entreprise qui administre le chantier</strong>.
                      BÂTIR+ PRO les traite uniquement pour son compte et selon ses instructions, en tant que
                      sous-traitant.
                    </p>
                  </Section>

                  <Section title="2. Quelles données ?" icon={Database}>
                    <ul className="list-disc pl-5 space-y-1">
                      <li>
                        <strong>Compte :</strong> nom, prénom, e-mail, numéro de téléphone (obligatoire, visible des
                        autres membres uniquement si vous l&apos;autorisez ou acceptez une demande), photo de profil
                        (facultative), langue, rôle, équipe et chantiers rejoints.
                      </li>
                      <li>
                        <strong>Activité de chantier :</strong> tâches et fichiers du planning, demandes de matériel et
                        pièces jointes, réclamations (zone et lieu, observation, nom de l&apos;occupant, rendez-vous, notes et photos de
                        suivi),
                        heures et absences, signatures des causeries sécurité, messages du tchat, outillage affecté.
                      </li>
                      <li>
                        <strong>Quitus :</strong> nom du client ou de l&apos;occupant, bâtiment, étage et logement,
                        description des travaux, réponses au formulaire, photos, nom et signature manuscrite du
                        signataire, date de signature, et nom du membre qui a créé le quitus. Évitez de photographier
                        des personnes ou des objets personnels.
                      </li>
                      <li>
                        <strong>Abonnement payant :</strong> nom et adresse de facturation de l&apos;entreprise, e-mail
                        du propriétaire, numéro de TVA éventuel, offre et état du paiement. Les coordonnées bancaires
                        sont saisies chez Stripe : nous n&apos;y avons pas accès.
                      </li>
                      <li>
                        <strong>Données techniques :</strong> identifiant de notification et type de navigateur pour
                        les notifications push, données de vérification anti-robot (Google reCAPTCHA), préférences
                        enregistrées dans votre navigateur (langue, session). Si l&apos;application rencontre une
                        erreur, un rapport technique est envoyé : message d&apos;erreur, page, version et type de
                        navigateur, sans votre nom ni le contenu saisi ; e-mails et numéros y sont masqués.
                      </li>
                      <li>
                        <strong>Copie sur votre appareil :</strong> si « Rester connecté » est coché, les données que
                        votre compte a déjà reçues (compte, membres et activité de vos chantiers) sont gardées dans
                        votre navigateur, pour s&apos;afficher plus vite et rester lisibles en cas de coupure du
                        réseau. L&apos;application ne chiffre pas cette copie : protégez votre appareil par un code et,
                        sur un appareil partagé, décochez « Rester connecté ».
                      </li>
                    </ul>
                    <p className="text-slate-600">
                      Merci de ne saisir aucune donnée de santé : pour une absence, indiquez seulement son type
                      (congés, absence justifiée, intempéries), sans détail médical.
                    </p>
                  </Section>

                  <Section title="3. Pourquoi et sur quelle base ?" icon={Scale}>
                    <ul className="list-disc pl-5 space-y-1">
                      <li>Faire fonctionner le service et votre compte (exécution du contrat).</li>
                      <li>
                        Permettre à l&apos;entreprise de coordonner ses chantiers, de suivre les heures et la sécurité
                        (obligations et intérêt légitime de l&apos;employeur).
                      </li>
                      <li>
                        Faire constater la fin des travaux et en conserver la preuve (intérêt légitime de
                        l&apos;entreprise ou exécution de son contrat avec le client).
                      </li>
                      <li>
                        Gérer l&apos;abonnement et la facturation (exécution du contrat et obligations comptables).
                      </li>
                      <li>Vous envoyer des notifications (votre accord, donné dans le navigateur).</li>
                      <li>Sécuriser l&apos;accès au service et corriger ses erreurs (intérêt légitime).</li>
                    </ul>
                  </Section>

                  <Section title="4. Qui y a accès ?" icon={Lock} highlighted>
                    <p>
                      Seuls les membres validés du chantier, selon les droits attribués par son administrateur, ainsi
                      que nos prestataires techniques :
                    </p>
                    <ul className="list-disc pl-5 space-y-1">
                      <li>
                        <strong>Google Ireland Limited</strong> (Firebase) : base de données et fonctions serveur
                        situées en France, authentification, notifications push, vérification anti-robot (reCAPTCHA).
                      </li>
                      <li><strong>Vercel Inc.</strong> : hébergement du site et de l&apos;interface.</li>
                      <li>
                        <strong>Stripe Payments Europe, Limited</strong> (Irlande) : paiement en ligne, abonnements et
                        factures.
                      </li>
                    </ul>
                    <p>
                      Certains de ces prestataires peuvent traiter des données hors de l&apos;Union européenne, dans le
                      cadre du Data Privacy Framework UE–États-Unis ou de clauses contractuelles types de la Commission
                      européenne. Aucune donnée n&apos;est vendue.
                    </p>
                  </Section>

                  <Section title="5. Cookies et traceurs" icon={Cookie}>
                    <p>
                      Seuls les éléments nécessaires au fonctionnement (session, langue, sécurité et copie des données
                      décrite au point 2) sont utilisés. Aucun outil de mesure d&apos;audience ni outil publicitaire n&apos;est activé à ce
                      jour. S&apos;ils l&apos;étaient, ils ne seraient chargés qu&apos;après votre accord, que vous
                      pourriez retirer à tout moment.
                    </p>
                  </Section>

                  <Section title="6. Combien de temps ?" icon={Clock}>
                    <ul className="list-disc pl-5 space-y-1">
                      <li>
                        <strong>Compte :</strong> tant qu&apos;il est actif, puis suppression dans les 30 jours suivant
                        votre demande, ou après 3 ans d&apos;inactivité.
                      </li>
                      <li>
                        <strong>Données de chantier :</strong> durée fixée par l&apos;entreprise cliente, dans la limite
                        de ses obligations légales, puis suppression ou restitution à la fin du contrat. Une réclamation archivée, ou un
                        dossier de quitus archivé sans quitus signé, est supprimé définitivement au bout de 30 jours.
                      </li>
                      <li>
                        <strong>Quitus :</strong> durée fixée par l&apos;entreprise cliente selon ses obligations et les
                        garanties applicables. Un quitus signé ne peut être ni modifié ni supprimé depuis
                        l&apos;application ; toute demande d&apos;effacement est examinée avec l&apos;entreprise
                        concernée.
                      </li>
                      <li>
                        <strong>Compte supprimé :</strong> vos messages du tchat restent sans votre nom. Les pointages,
                        réclamations, plannings, quitus et causeries sécurité signées restent au chantier, comme registres
                        de l&apos;entreprise.
                      </li>
                      <li>
                        <strong>Factures :</strong> 10 ans, durée légale de conservation des pièces comptables.
                      </li>
                      <li>
                        <strong>Identifiants de notification :</strong> supprimés à la déconnexion ou dès qu&apos;ils
                        ne sont plus valides.
                      </li>
                      <li>
                        <strong>Copie sur votre appareil :</strong> effacée à la déconnexion, au changement de compte,
                        quand l&apos;application apprend que votre accès à un chantier a été retiré, ou à
                        l&apos;ouverture suivante si l&apos;application n&apos;a pas servi depuis 30 jours (24 heures
                        après la connexion si « Rester connecté » est décoché). Un appareil éteint ou sans réseau garde sa copie jusqu&apos;à la prochaine ouverture de l&apos;application avec du réseau.
                        Vous pouvez aussi l&apos;effacer vous-même en supprimant les données du site dans votre
                        navigateur.
                      </li>
                    </ul>
                  </Section>

                  <Section title="7. Vos droits" icon={Mail}>
                    <p>
                      Vous disposez d&apos;un droit d&apos;accès, de rectification, d&apos;effacement,
                      d&apos;opposition, de limitation et de portabilité. Écrivez à <MailLink />. Nous répondons sous
                      un mois. Pour les données de chantier, nous transmettons votre demande à l&apos;entreprise
                      concernée.
                    </p>
                    <p className="text-xs text-slate-500">
                      Vous pouvez également introduire une réclamation auprès de la CNIL (www.cnil.fr).
                    </p>
                  </Section>
                </div>
              )}

              {activeTab === 'cgu' && (
                <div className="space-y-5">
                  <Section title="1. Objet">
                    <p>
                      <strong>BÂTIR+ PRO</strong> est un logiciel en ligne de coordination de chantier destiné aux
                      professionnels du bâtiment : entreprises, conducteurs de travaux, chefs d&apos;équipe,
                      compagnons et intervenants. Les présentes conditions encadrent son utilisation.
                    </p>
                  </Section>

                  <Section title="2. Acceptation">
                    <p>
                      La création d&apos;un compte suppose l&apos;acceptation des présentes conditions et de la
                      politique de confidentialité, exprimée en cochant la case prévue à cet effet lors de
                      l&apos;inscription.
                    </p>
                  </Section>

                  <Section title="3. Comptes et chantiers">
                    <p>
                      Le créateur d&apos;un chantier en devient l&apos;administrateur. Il valide les demandes
                      d&apos;accès, attribue les rôles et retire les accès des personnes qui quittent le chantier.
                      Chaque utilisateur garde ses identifiants confidentiels et ne partage pas son compte.
                    </p>
                  </Section>

                  <Section title="4. Contenus">
                    <p>
                      L&apos;entreprise et les utilisateurs sont responsables des informations qu&apos;ils saisissent
                      (tâches, réserves, heures, documents). Elles doivent être exactes et licites, sans donnée de
                      santé ni contenu inutilement personnel. L&apos;entreprise informe ses salariés et les occupants
                      concernés.
                    </p>
                  </Section>

                  <Section title="5. Offres et tarifs">
                    <ul className="list-disc pl-5 space-y-1">
                      <li>
                        <strong>Essentiel</strong> (gratuit) : {BILLING_PLANS.essentiel.maxAccounts} comptes,
                        {' '}{BILLING_PLANS.essentiel.maxActiveProjects} chantier actif et {storageGo(BILLING_PLANS.essentiel)} de stockage.
                      </li>
                      <li>
                        <strong>Équipe</strong> (49&nbsp;€ par mois ou 490&nbsp;€ par an) : {BILLING_PLANS.equipe.maxAccounts}
                        {' '}comptes, {BILLING_PLANS.equipe.maxActiveProjects} chantiers actifs et {storageGo(BILLING_PLANS.equipe)} de stockage.
                      </li>
                      <li>
                        <strong>Pro</strong> (89&nbsp;€ par mois ou 890&nbsp;€ par an) : {BILLING_PLANS.pro.maxAccounts}
                        {' '}comptes, chantiers sans limite et {storageGo(BILLING_PLANS.pro)} de stockage.
                      </li>
                      <li>
                        <strong>Entreprise</strong> (199&nbsp;€ par mois ou 1&nbsp;990&nbsp;€ par an) :
                        {' '}{BILLING_PLANS.entreprise.maxAccounts} comptes, chantiers sans limite et
                        {' '}{storageGo(BILLING_PLANS.entreprise)} de stockage. Au-delà, sur devis.
                      </li>
                    </ul>
                    <p>
                      Les comptes sont comptés par entreprise, administrateurs compris. À la limite, l&apos;ajout est
                      refusé : aucun dépassement n&apos;est facturé et personne n&apos;est retiré. Les abonnements Pro
                      souscrits avant l&apos;instauration du plafond de comptes restent sans limite de comptes.
                    </p>
                    <p>
                      Le stockage est compté par entreprise, tous chantiers confondus, archives comprises. À la limite,
                      l&apos;ajout de nouveaux documents est refusé ; les fichiers déjà enregistrés sont conservés et
                      restent consultables.
                    </p>
                    <p>
                      TVA non applicable, article 293&nbsp;B du CGI. Si l&apos;éditeur devient redevable de la TVA,
                      elle s&apos;ajoute aux prix indiqués et les abonnés en sont informés au préalable.
                    </p>
                  </Section>

                  <Section title="6. Abonnement et paiement">
                    <p>
                      L&apos;abonnement est réservé aux professionnels. Il est mensuel ou annuel, payable
                      d&apos;avance, et se renouvelle automatiquement pour la même durée. Le paiement en ligne est
                      assuré par Stripe : BÂTIR+ PRO n&apos;a pas accès aux coordonnées bancaires. Le bon de commande
                      et le virement sont acceptés pour l&apos;offre Entreprise annuelle.
                    </p>
                    <p>
                      Le propriétaire de l&apos;entreprise peut résilier à tout moment depuis le menu
                      «&nbsp;Abonnement&nbsp;». La résiliation prend effet à la fin de la période déjà payée ; les
                      limites de l&apos;offre Essentiel s&apos;appliquent ensuite.
                    </p>
                    <p>
                      Si l&apos;entreprise a alors plus de chantiers actifs que n&apos;en permet sa nouvelle offre, elle
                      dispose de {PROJECT_CHOICE_DAYS} jours pour choisir ceux qui restent actifs. Les autres passent
                      ensuite en lecture seule : ils restent consultables, mais plus rien ne peut y être ajouté ni
                      modifié. Sans choix de sa part, les chantiers les plus récents restent actifs. Rien n&apos;est
                      supprimé du fait de ce changement, et une offre suffisante rouvre ces chantiers. La même règle
                      s&apos;applique au passage à une offre plus petite.
                    </p>
                    <p>
                      En cas de retard de paiement, l&apos;offre reste active {PAYMENT_GRACE_DAYS.charge_automatically} jours
                      (paiement par carte ou prélèvement) ou {PAYMENT_GRACE_DAYS.send_invoice} jours (facture à régler
                      par virement), puis les limites de l&apos;offre Essentiel s&apos;appliquent jusqu&apos;à la
                      régularisation. Les chantiers en trop passent alors en lecture seule dès la fin de ce délai, sans
                      délai de choix supplémentaire. Tout retard entraîne de plein droit des pénalités au taux de refinancement de
                      la Banque centrale européenne majoré de 10 points, ainsi qu&apos;une indemnité forfaitaire de
                      40&nbsp;€ pour frais de recouvrement. Aucun escompte n&apos;est accordé pour paiement anticipé.
                    </p>
                    <p>
                      Toute modification de prix est annoncée aux abonnés avant de s&apos;appliquer, au plus tôt au
                      renouvellement suivant.
                    </p>
                  </Section>

                  <Section title="7. Disponibilité">
                    <p>
                      Nous faisons nos meilleurs efforts pour assurer l&apos;accès au service 24h/24, hors maintenance
                      et incidents des prestataires techniques. BÂTIR+ PRO est un outil d&apos;aide à
                      l&apos;organisation : il ne remplace pas les documents et obligations réglementaires du chantier.
                    </p>
                  </Section>

                  <Section title="8. Responsabilité">
                    <p>
                      Notre responsabilité est limitée aux dommages directs prouvés et ne couvre pas l&apos;usage fait
                      des informations par les utilisateurs.
                    </p>
                  </Section>

                  <Section title="9. Suspension et fin">
                    <p>
                      Un accès peut être suspendu en cas d&apos;usage non conforme. Vous pouvez demander à tout moment
                      la suppression de votre compte à <MailLink />. L&apos;entreprise peut obtenir l&apos;export de
                      ses données avant leur suppression.
                    </p>
                  </Section>

                  <Section title="10. Évolution">
                    <p>
                      Les présentes conditions peuvent évoluer. Toute modification importante est signalée dans
                      l&apos;application.
                    </p>
                  </Section>

                  <Section title="11. Droit applicable">
                    <p>
                      Les présentes conditions sont soumises au droit français. Les tribunaux compétents sont ceux du
                      ressort du siège de l&apos;éditeur.
                    </p>
                  </Section>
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
