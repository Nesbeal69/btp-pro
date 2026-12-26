// Textes des notifications, rendus côté serveur dans la langue de chaque destinataire.
// Chaque notification conserve aussi sa clé (`textKey`) et ses paramètres (`textParams`).

const LANGUAGES = ["fr", "en", "pt", "ro"];
const DATE_LOCALES = { fr: "fr-FR", en: "en-GB", pt: "pt-PT", ro: "ro-RO" };
const TITLE_MAX = 200;
const MESSAGE_MAX = 1000;

function notificationLanguage(profile) {
  const language = String(profile?.language || profile?.locale || "fr").trim().toLowerCase().split(/[-_]/)[0];
  return LANGUAGES.includes(language) ? language : "fr";
}

/** Date « AAAA-MM-JJ » (ou ISO) affichée à la manière du destinataire, sans décalage de fuseau. */
function formatDate(value, language) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return String(value || "");
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat(DATE_LOCALES[language] || DATE_LOCALES.fr, {
    day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC",
  }).format(date);
}

const LABELS = {
  fr: {
    allProject: "tout le chantier", building: "Zone", apartment: "Lieu", floor: "Étage",
    conditions: { broken: "en panne", repair: "en réparation", missing: "manquant" },
    serial: "N°", more: n => `et ${n} autre(s)`,
    pushFallback: "Vous avez une nouvelle notification.",
  },
  en: {
    allProject: "the whole site", building: "Zone", apartment: "Location", floor: "Floor",
    conditions: { broken: "broken", repair: "under repair", missing: "missing" },
    serial: "No.", more: n => `and ${n} more`,
    pushFallback: "You have a new notification.",
  },
  pt: {
    allProject: "toda a obra", building: "Zona", apartment: "Local", floor: "Piso",
    conditions: { broken: "avariada", repair: "em reparação", missing: "em falta" },
    serial: "N.º", more: n => `e mais ${n}`,
    pushFallback: "Tem uma nova notificação.",
  },
  ro: {
    allProject: "tot șantierul", building: "Zona", apartment: "Locația", floor: "Etaj",
    conditions: { broken: "defectă", repair: "în reparație", missing: "lipsă" },
    serial: "Nr.", more: n => `și încă ${n}`,
    pushFallback: "Aveți o notificare nouă.",
  },
};

const toolLabel = (item, labels) => [item?.name, item?.serial ? `${labels.serial} ${item.serial}` : ""]
  .filter(Boolean).join(" · ");
const toolList = (items, labels) => {
  const list = Array.isArray(items) ? items : [];
  const shown = list.slice(0, 5).map(item => toolLabel(item, labels));
  return list.length > 5 ? `${shown.join(", ")} ${labels.more(list.length - 5)}` : shown.join(", ");
};
const rdvSuffix = (p, language, word, at) => (p.rdvDate
  ? ` — ${word} ${formatDate(p.rdvDate, language)}${p.rdvTime ? ` ${at} ${p.rdvTime}` : ""}`
  : "");
// Le chantier n'est pas répété dans le texte : la cloche est déjà propre au chantier et le push l'ajoute.
const location = (p, labels) => [
  p.building ? `${labels.building} ${p.building}` : "",
  p.apartment ? `${labels.apartment} ${p.apartment}` : "",
  p.floor ? `${labels.floor} ${p.floor}` : "",
].filter(Boolean).join(" · ");
const detail = p => (p.detail ? ` — ${p.detail}` : "");
const reminderLine = (p, labels) => [location(p, labels), `${p.time} — ${p.observation}`].filter(Boolean).join(" · ");

const COPY = {
  fr: {
    "planning.plan": (p, l) => ["Nouvelle feuille de route", `Planning mis à jour pour le ${formatDate(p.date, "fr")} (${p.teamName || l.allProject})`],
    "planning.assigned": p => ["Nouvelle feuille de route", `Une tâche vous a été assignée pour le ${formatDate(p.date, "fr")}.`],
    "planning.reminder": p => [`Tâche à ${p.time} : ${p.task}`, `${p.time} — ${p.task}${detail(p)}`],
    "requests.created": p => ["Nouvelle demande de matériel", `${p.requester} a demandé : ${p.items} (x${p.quantity})`],
    "requests.received": p => ["Matériel disponible au dépôt", `Votre demande de ${p.items} (quantité : ${p.quantity}) est arrivée au dépôt le ${formatDate(p.date, "fr")}.`],
    "reclamations.created": p => ["Nouvelle réclamation", `Lieu ${p.apartment} : ${p.observation}${rdvSuffix(p, "fr", "RDV", "à")}`],
    "reclamations.transferred": p => ["Réclamation affectée à votre équipe", `Une réclamation concernant le lieu ${p.apartment || "indiqué"} a été affectée à votre équipe.`],
    "reclamations.reminder": (p, l) => [`Rendez-vous réclamation à ${p.time}`, reminderLine(p, l)],
    "tools.created": (p, l) => ["Nouvel outil dans le parc", `${toolLabel(p, l)} a été ajouté au parc.`],
    "tools.assigned": (p, l) => [
      p.count > 1 ? `${p.count} outils attribués` : "Outil attribué",
      p.teamName ? `Attribué à l'équipe ${p.teamName} : ${toolList(p.items, l)}.` : `Vous avez reçu : ${toolList(p.items, l)}.`,
    ],
    "tools.problem": (p, l) => ["Problème signalé sur un outil", `${toolLabel(p, l)} : ${l.conditions[p.condition] || p.condition}${detail(p)}`],
    "security.talk": p => ["Nouvelle causerie sécurité", `Nouvelle causerie à consulter : ${p.title}`],
    "accounts.requested": p => ["Demande d'accès au chantier", `${p.name || "Une personne"} demande à rejoindre le chantier.`],
    "accounts.approved": () => ["Accès accepté", "Vous avez maintenant accès au chantier."],
    "accounts.passwordLink": p => ["Lien de mot de passe créé", `${p.by || "Un administrateur"} a créé un lien pour changer votre mot de passe. Si vous ne l'avez pas demandé, parlez-en avec cette personne.`],
  },
  en: {
    "planning.plan": (p, l) => ["New daily plan", `Schedule updated for ${formatDate(p.date, "en")} (${p.teamName || l.allProject})`],
    "planning.assigned": p => ["New daily plan", `A task has been assigned to you for ${formatDate(p.date, "en")}.`],
    "planning.reminder": p => [`Task at ${p.time}: ${p.task}`, `${p.time} — ${p.task}${detail(p)}`],
    "requests.created": p => ["New material request", `${p.requester} requested: ${p.items} (x${p.quantity})`],
    "requests.received": p => ["Material available at the depot", `Your request for ${p.items} (quantity: ${p.quantity}) arrived at the depot on ${formatDate(p.date, "en")}.`],
    "reclamations.created": p => ["New snag", `Location ${p.apartment}: ${p.observation}${rdvSuffix(p, "en", "Appointment", "at")}`],
    "reclamations.transferred": p => ["Snag assigned to your team", `A snag for location ${p.apartment || "concerned"} has been assigned to your team.`],
    "reclamations.reminder": (p, l) => [`Snag appointment at ${p.time}`, reminderLine(p, l)],
    "tools.created": (p, l) => ["New tool in the inventory", `${toolLabel(p, l)} has been added to the inventory.`],
    "tools.assigned": (p, l) => [
      p.count > 1 ? `${p.count} tools assigned` : "Tool assigned",
      p.teamName ? `Assigned to team ${p.teamName}: ${toolList(p.items, l)}.` : `You received: ${toolList(p.items, l)}.`,
    ],
    "tools.problem": (p, l) => ["Tool issue reported", `${toolLabel(p, l)}: ${l.conditions[p.condition] || p.condition}${detail(p)}`],
    "security.talk": p => ["New safety briefing", `New briefing to review: ${p.title}`],
    "accounts.requested": p => ["Site access request", `${p.name || "Someone"} is asking to join the site.`],
    "accounts.approved": () => ["Access approved", "You now have access to the site."],
    "accounts.passwordLink": p => ["Password link created", `${p.by || "An administrator"} created a link to change your password. If you did not ask for it, talk to them.`],
  },
  pt: {
    "planning.plan": (p, l) => ["Nova folha de serviço", `Planeamento atualizado para ${formatDate(p.date, "pt")} (${p.teamName || l.allProject})`],
    "planning.assigned": p => ["Nova folha de serviço", `Foi-lhe atribuída uma tarefa para ${formatDate(p.date, "pt")}.`],
    "planning.reminder": p => [`Tarefa às ${p.time}: ${p.task}`, `${p.time} — ${p.task}${detail(p)}`],
    "requests.created": p => ["Novo pedido de material", `${p.requester} pediu: ${p.items} (x${p.quantity})`],
    "requests.received": p => ["Material disponível no armazém", `O seu pedido de ${p.items} (quantidade: ${p.quantity}) chegou ao armazém em ${formatDate(p.date, "pt")}.`],
    "reclamations.created": p => ["Nova reclamação", `Local ${p.apartment}: ${p.observation}${rdvSuffix(p, "pt", "Visita", "às")}`],
    "reclamations.transferred": p => ["Reclamação atribuída à sua equipa", `Uma reclamação relativa ao local ${p.apartment || "em causa"} foi atribuída à sua equipa.`],
    "reclamations.reminder": (p, l) => [`Visita de reclamação às ${p.time}`, reminderLine(p, l)],
    "tools.created": (p, l) => ["Nova ferramenta no inventário", `${toolLabel(p, l)} foi adicionada ao inventário.`],
    "tools.assigned": (p, l) => [
      p.count > 1 ? `${p.count} ferramentas atribuídas` : "Ferramenta atribuída",
      p.teamName ? `Atribuída à equipa ${p.teamName}: ${toolList(p.items, l)}.` : `Recebeu: ${toolList(p.items, l)}.`,
    ],
    "tools.problem": (p, l) => ["Problema reportado numa ferramenta", `${toolLabel(p, l)}: ${l.conditions[p.condition] || p.condition}${detail(p)}`],
    "security.talk": p => ["Nova reunião de segurança", `Nova reunião para consultar: ${p.title}`],
    "accounts.requested": p => ["Pedido de acesso à obra", `${p.name || "Uma pessoa"} pede para entrar na obra.`],
    "accounts.approved": () => ["Acesso aceite", "Já tem acesso à obra."],
    "accounts.passwordLink": p => ["Ligação de palavra-passe criada", `${p.by || "Um administrador"} criou uma ligação para alterar a sua palavra-passe. Se não a pediu, fale com essa pessoa.`],
  },
  ro: {
    "planning.plan": (p, l) => ["Fișă de lucru nouă", `Planificare actualizată pentru ${formatDate(p.date, "ro")} (${p.teamName || l.allProject})`],
    "planning.assigned": p => ["Fișă de lucru nouă", `Vi s-a atribuit o sarcină pentru ${formatDate(p.date, "ro")}.`],
    "planning.reminder": p => [`Sarcină la ${p.time}: ${p.task}`, `${p.time} — ${p.task}${detail(p)}`],
    "requests.created": p => ["Cerere nouă de materiale", `${p.requester} a cerut: ${p.items} (x${p.quantity})`],
    "requests.received": p => ["Materiale disponibile la depozit", `Cererea dvs. pentru ${p.items} (cantitate: ${p.quantity}) a ajuns la depozit pe ${formatDate(p.date, "ro")}.`],
    "reclamations.created": p => ["Reclamație nouă", `Locația ${p.apartment}: ${p.observation}${rdvSuffix(p, "ro", "Programare", "la")}`],
    "reclamations.transferred": p => ["Reclamație atribuită echipei dvs.", `O reclamație privind locația ${p.apartment || "vizată"} a fost atribuită echipei dvs.`],
    "reclamations.reminder": (p, l) => [`Programare reclamație la ${p.time}`, reminderLine(p, l)],
    "tools.created": (p, l) => ["Unealtă nouă în inventar", `${toolLabel(p, l)} a fost adăugată în inventar.`],
    "tools.assigned": (p, l) => [
      p.count > 1 ? `${p.count} unelte atribuite` : "Unealtă atribuită",
      p.teamName ? `Atribuită echipei ${p.teamName}: ${toolList(p.items, l)}.` : `Ați primit: ${toolList(p.items, l)}.`,
    ],
    "tools.problem": (p, l) => ["Problemă semnalată la o unealtă", `${toolLabel(p, l)}: ${l.conditions[p.condition] || p.condition}${detail(p)}`],
    "security.talk": p => ["Discuție nouă de siguranță", `Discuție nouă de consultat: ${p.title}`],
    "accounts.requested": p => ["Cerere de acces la șantier", `${p.name || "O persoană"} cere să se alăture șantierului.`],
    "accounts.approved": () => ["Acces acceptat", "Aveți acum acces la șantier."],
    "accounts.passwordLink": p => ["Link de parolă creat", `${p.by || "Un administrator"} a creat un link pentru schimbarea parolei dvs. Dacă nu l-ați cerut, discutați cu persoana respectivă.`],
  },
};

const TEXT_KEYS = Object.freeze(Object.keys(COPY.fr));

const truncate = (value, max) => {
  const text = String(value ?? "");
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

/** Titre et message d'une notification dans la langue demandée (français par défaut). */
function renderNotification(textKey, params = {}, language = "fr") {
  const lang = LANGUAGES.includes(language) ? language : "fr";
  const template = COPY[lang][textKey] || COPY.fr[textKey];
  if (!template) throw new Error(`Unknown notification text key: ${textKey}`);
  const [title, message] = template(params, LABELS[lang]);
  return { title: truncate(title, TITLE_MAX), message: truncate(message, MESSAGE_MAX) };
}

// Résumé des push gardés pendant le mode repos (au moins deux alertes).
const DIGEST_TITLES = {
  fr: count => `${count} alertes depuis la fin de journée`,
  en: count => `${count} alerts since the end of the day`,
  pt: count => `${count} alertas desde o fim do dia`,
  ro: count => `${count} alerte de la sfârșitul zilei`,
};
function digestTitle(language, count) {
  return (DIGEST_TITLES[language] || DIGEST_TITLES.fr)(count);
}

/** Texte de secours d'un push sans message, dans la langue du destinataire. */
function pushFallbackMessage(language) {
  return (LABELS[language] || LABELS.fr).pushFallback;
}

module.exports = { LANGUAGES, TEXT_KEYS, digestTitle, formatDate, notificationLanguage, pushFallbackMessage, renderNotification };
