import { createContext, useContext, useRef, useState } from 'react';
import { PILLAR_EXAMPLE_CONTEXT, pillarData } from './content.js';
import { usePreferences } from './preferences.jsx';

const PillarContext = createContext(null);

export function PillarProvider({ children }) {
  const dialog = useRef(null);
  const [pillar, setPillar] = useState(null);

  function openPillar(number) {
    setPillar(pillarData[number]);
    dialog.current.showModal();
    dialog.current.querySelector('.pillar-modal-inner').scrollTop = 0;
  }

  return (
    <PillarContext.Provider value={{ dialog, pillar, openPillar }}>
      {children}
    </PillarContext.Provider>
  );
}

export function usePillar() {
  return useContext(PillarContext);
}

export function Dialog({ dialog, children, ...props }) {
  const { t } = usePreferences();
  return (
    <dialog
      {...props}
      ref={dialog}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close('cancel');
      }}
    >
      <form method="dialog" className="scenario-modal-close-form">
        <button
          type="submit"
          value="cancel"
          className="scenario-modal-close"
          aria-label={t('关闭')}
        >
          ×
        </button>
      </form>
      {children}
    </dialog>
  );
}

export function PillarDialog() {
  const { t } = usePreferences();
  const { dialog, pillar } = usePillar();
  const highlightTimer = useRef(null);

  function showConcept(event) {
    event.preventDefault();
    dialog.current.close();
    requestAnimationFrame(() => {
      const target = document.getElementById(pillar.conceptId);
      clearTimeout(highlightTimer.current);
      document.querySelector('.is-spotlighted')?.classList.remove('is-spotlighted');
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      void target.offsetWidth;
      target.classList.add('is-spotlighted');
      highlightTimer.current = setTimeout(() => target.classList.remove('is-spotlighted'), 2400);
    });
  }

  return (
    <Dialog id="pillarModal" className="pillar-modal" aria-label={t('四阶释义')} dialog={dialog}>
      <div className="pillar-modal-inner">
        {pillar && (
          <>
            <div className="pillar-modal-head">
              <div className="pillar-modal-num">{t(pillar.num)}</div>
              <div className="pillar-modal-han">{t(pillar.han)}</div>
              <div className="pillar-modal-saying">{t(pillar.saying)}</div>
            </div>
            <div className="pillar-modal-body">
              <PillarBlock marker="壹" label="《传习录》出处">
                <blockquote className="pillar-modal-quote">{t(pillar.quote)}</blockquote>
                <p className="pillar-modal-cite">{t(pillar.cite)}</p>
              </PillarBlock>
              <PillarBlock marker="贰" label="防越界之闸">
                <p className="pillar-modal-text">{t(pillar.guard)}</p>
              </PillarBlock>
              <PillarBlock marker="叁" label="一例 · 事上磨练">
                <p className="pillar-modal-example-context">{t(PILLAR_EXAMPLE_CONTEXT)}</p>
                <p className="pillar-modal-text">{t(pillar.example)}</p>
              </PillarBlock>
              <PillarBlock marker="肆" label="所涉心学要义">
                <a
                  className="pillar-modal-link"
                  href={'#' + pillar.conceptId}
                  onClick={showConcept}
                >
                  → {t(`见〈${pillar.conceptName}〉`)}
                </a>
                <p className="pillar-modal-text">{t(pillar.conceptNote)}</p>
              </PillarBlock>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}

function PillarBlock({ marker, label, children }) {
  const { t } = usePreferences();
  return (
    <div className="pillar-modal-block">
      <h4 className="pillar-modal-label">
        <span className="pillar-modal-marker">{t(marker)}</span>
        {t(label)}
      </h4>
      {children}
    </div>
  );
}
