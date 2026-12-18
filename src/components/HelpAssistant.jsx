import { useId, useMemo, useState } from 'react';
import {
  AlertTriangle, CalendarDays, ChevronDown, ClipboardList, Clock, Home, Lock, MessageCircle, Moon, Search,
  Shield, Users, Wrench,
} from 'lucide-react';
import { Sheet } from './ui/Sheet';
import {
  HELP_TAB_LABEL_KEYS,
  helpAnswer,
  helpLabels,
  helpSuggestions,
  searchHelp,
  visibleHelpCards,
} from '../help/helpContent';

const ICONS = {
  home: Home, calendar: CalendarDays, alert: AlertTriangle, clipboard: ClipboardList, clock: Clock,
  users: Users, moon: Moon, wrench: Wrench, shield: Shield, chat: MessageCircle,
};
const TONES = {
  slate: 'bg-slate-100 text-slate-700', cyan: 'bg-cyan-100 text-cyan-700', red: 'bg-red-100 text-red-700',
  amber: 'bg-amber-100 text-amber-700', blue: 'bg-blue-100 text-blue-700', emerald: 'bg-emerald-100 text-emerald-700',
  indigo: 'bg-indigo-100 text-indigo-700', violet: 'bg-violet-100 text-violet-700',
  orange: 'bg-orange-100 text-orange-700', sky: 'bg-sky-100 text-sky-700',
};

// Assistant d'aide : aperçu des onglets en cartes et questions avec recherche par mots-clés,
// adaptés au profil (`audience`) et aux onglets accessibles (`canAccess`). Aucun appel externe.
export default function HelpAssistant({ t, audience, canAccess, onNavigate, onClose }) {
  const [section, setSection] = useState('overview');
  const labels = useMemo(() => helpLabels(t), [t]);
  const openTab = tab => {
    onClose();
    onNavigate(tab);
  };

  return (
    <Sheet placement="center" title={t('help.title')} subtitle={t('help.subtitle')} closeLabel={t('common.close')} onClose={onClose}>
      <div role="tablist" aria-label={t('help.title')} className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1">
        {['overview', 'questions'].map(id => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={section === id}
            onClick={() => setSection(id)}
            className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${section === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
          >
            {t(id === 'overview' ? 'help.overview' : 'help.questionsTab')}
          </button>
        ))}
      </div>
      {section === 'overview'
        ? <HelpCards t={t} labels={labels} audience={audience} canAccess={canAccess} onOpenTab={openTab} />
        : <HelpQuestions t={t} labels={labels} audience={audience} canAccess={canAccess} onOpenTab={openTab} />}
    </Sheet>
  );
}

function OpenTabButton({ t, tab, onOpenTab, compact = false }) {
  const tabLabel = t(HELP_TAB_LABEL_KEYS[tab]);
  return (
    <button
      type="button"
      onClick={() => onOpenTab(tab)}
      aria-label={t('help.openTab', { tab: tabLabel })}
      className={`inline-flex items-center rounded-lg font-bold text-blue-700 hover:bg-blue-50 ${compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-1 text-xs'}`}
    >
      {compact ? t('help.open') : t('help.openTab', { tab: tabLabel })} →
    </button>
  );
}

function Restricted({ t }) {
  return (
    <p className="flex items-start gap-1 text-[10px] font-semibold text-slate-500">
      <Lock className="mt-px h-3 w-3 shrink-0" aria-hidden="true" />
      {t('help.restricted')}
    </p>
  );
}

function HelpCards({ t, labels, audience, canAccess, onOpenTab }) {
  const cards = visibleHelpCards(audience, canAccess);
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {cards.map(card => {
        const Icon = ICONS[card.icon];
        return (
          <li
            key={card.id}
            className={`flex flex-col gap-1.5 rounded-2xl border p-3 ${card.accessible ? 'border-slate-200 bg-white' : 'border-dashed border-slate-200 bg-slate-50'}`}
          >
            <div className="flex items-center gap-2">
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${card.accessible ? TONES[card.tone] : 'bg-slate-200 text-slate-400'}`}>
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <h4 className={`min-w-0 text-xs font-black leading-tight ${card.accessible ? 'text-slate-900' : 'text-slate-500'}`}>
                {t(`help.cards.${card.id}.title`)}
              </h4>
            </div>
            {card.adminBadge && (
              <span className="self-start rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-700">
                {t('help.adminOnly')}
              </span>
            )}
            <p className={`text-[11px] leading-4 ${card.accessible ? 'text-slate-600' : 'text-slate-400'}`}>
              {t(`help.cards.${card.id}.text`, labels)}
            </p>
            {card.showExtra && card.accessible && (
              <p className="text-[11px] font-semibold leading-4 text-slate-800">{t(`help.cards.${card.id}.extra`, labels)}</p>
            )}
            <div className="mt-auto pt-0.5">
              {!card.accessible && <Restricted t={t} />}
              {card.openTab && <OpenTabButton t={t} tab={card.openTab} onOpenTab={onOpenTab} compact />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function HelpQuestions({ t, labels, audience, canAccess, onOpenTab }) {
  const searchId = useId();
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(null);
  const suggestions = helpSuggestions(audience, canAccess);
  const searching = query.trim().length > 0;
  const results = searching ? searchHelp(query, t) : [];

  return (
    <div className="space-y-3">
      <div className="relative">
        <label htmlFor={searchId} className="sr-only">{t('help.searchLabel')}</label>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input
          id={searchId}
          type="search"
          value={query}
          onChange={event => { setQuery(event.target.value); setExpanded(null); }}
          placeholder={t('help.searchPlaceholder')}
          autoComplete="off"
          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-400 focus:bg-white focus:outline-none"
        />
      </div>

      {searching && (
        <section aria-live="polite" className="space-y-2">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t('help.results')}</h4>
          {results.length === 0
            ? <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">{t('help.noResult')}</p>
            : (
              <QuestionList
                t={t} labels={labels} audience={audience} canAccess={canAccess} onOpenTab={onOpenTab}
                questions={results} expanded={expanded ?? results[0].id} onToggle={setExpanded}
              />
            )}
        </section>
      )}

      {(!searching || results.length === 0) && (
        <section className="space-y-2">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t('help.suggestions')}</h4>
          <QuestionList
            t={t} labels={labels} audience={audience} canAccess={canAccess} onOpenTab={onOpenTab}
            questions={suggestions} expanded={expanded} onToggle={setExpanded}
          />
        </section>
      )}
    </div>
  );
}

function QuestionList({ t, labels, audience, canAccess, onOpenTab, questions, expanded, onToggle }) {
  return (
    <ul className="space-y-1.5">
      {questions.map(question => {
        const isOpen = expanded === question.id;
        const answer = helpAnswer(question, audience, canAccess);
        const panelId = `help-answer-${question.id}`;
        return (
          <li key={question.id} className="rounded-xl border border-slate-200 bg-white">
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={panelId}
              onClick={() => onToggle(isOpen ? '' : question.id)}
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              {t(`help.questions.${question.id}.q`)}
              <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {isOpen && (
              <div id={panelId} className="space-y-1.5 border-t border-slate-100 px-3 py-2">
                <p className="text-xs leading-5 text-slate-700">{t(answer.answerKey, labels)}</p>
                {!answer.accessible && <Restricted t={t} />}
                {answer.openTab && <OpenTabButton t={t} tab={answer.openTab} onOpenTab={onOpenTab} />}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
