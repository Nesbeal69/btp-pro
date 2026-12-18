import { useId, useMemo, useState } from 'react';
import { ChevronDown, Lock, Search } from 'lucide-react';
import { Sheet } from './ui/Sheet';
import {
  HELP_TAB_LABEL_KEYS,
  helpAnswer,
  helpLabels,
  helpSuggestions,
  searchHelp,
} from '../help/helpContent';

// Assistant d'aide : recherche par mots-clés et questions fréquentes, adaptées au profil
// (`audience`) et aux onglets accessibles (`canAccess`). Aucun appel externe.
export default function HelpAssistant({ t, audience, canAccess, onNavigate, onClose }) {
  const labels = useMemo(() => helpLabels(t), [t]);
  const openTab = tab => {
    onClose();
    onNavigate(tab);
  };

  return (
    <Sheet placement="center" title={t('help.title')} subtitle={t('help.subtitle')} closeLabel={t('common.close')} onClose={onClose}>
      <HelpQuestions t={t} labels={labels} audience={audience} canAccess={canAccess} onOpenTab={openTab} />
    </Sheet>
  );
}

function OpenTabButton({ t, tab, onOpenTab }) {
  const tabLabel = t(HELP_TAB_LABEL_KEYS[tab]);
  return (
    <button
      type="button"
      onClick={() => onOpenTab(tab)}
      className="inline-flex items-center rounded-lg px-2 py-1 text-xs font-bold text-blue-700 hover:bg-blue-50"
    >
      {t('help.openTab', { tab: tabLabel })} →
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
