import { useRef, type KeyboardEvent } from 'react';
import { GameIcon, type GameIconName } from './GameIcon';

export interface SectionTab<T extends string> {
  id: T;
  icon: GameIconName;
  label: string;
  /** One short live line under the label (hidden on phones, still read aloud). */
  line?: string;
  /** Things waiting there: a small number on the icon. */
  badge?: number;
}

/** Id of the tab button and of the panel it opens. */
export const tabId = (group: string, id: string) => `${group}-tab-${id}`;
export const panelId = (group: string, id: string) => `${group}-panel-${id}`;

/** A row of tabs. Arrows move the focus, Enter or Space opens: every opening is a step for the Back button. */
export function SectionTabs<T extends string>({ group, className, label, tabs, value, onPick }: {
  group: string; className: string; label: string; tabs: readonly SectionTab<T>[]; value: T; onPick: (id: T) => void;
}) {
  const row = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent) => {
    const all = [...(row.current?.querySelectorAll<HTMLButtonElement>('[role=tab]') ?? [])];
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const to = e.key === 'ArrowRight' ? at + 1 : e.key === 'ArrowLeft' ? at - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : null;
    if (to == null || at < 0) return;
    e.preventDefault();
    all[(to + all.length) % all.length]!.focus();
  };
  return (
    <div ref={row} className={className} role="tablist" aria-label={label} onKeyDown={onKey}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          id={tabId(group, tab.id)}
          data-tab={tab.id}
          aria-selected={tab.id === value}
          aria-controls={tab.id === value ? panelId(group, tab.id) : undefined}
          tabIndex={tab.id === value ? 0 : -1}
          onClick={() => onPick(tab.id)}
        >
          <span className="tab-icon">
            <GameIcon name={tab.icon} />
            {!!tab.badge && <span className="tab-badge" aria-hidden={tab.line ? true : undefined}>{tab.badge > 99 ? '99+' : tab.badge}</span>}
          </span>
          <span className="tab-text">
            <b>{tab.label}</b>
            {tab.line && <small>{tab.line}</small>}
          </span>
        </button>
      ))}
    </div>
  );
}
