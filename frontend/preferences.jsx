import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';

const Preferences = createContext(null);
const identity = (text) => text;
const toggles = {
  style: {
    label: '语体切换 · 文白',
    options: [
      ['classical', '文', '文言'],
      ['vernacular', '白', '白话'],
    ],
  },
  script: {
    label: '字体切换 · 简繁',
    options: [
      ['cn', '简', '简体'],
      ['tw', '繁', '繁體'],
    ],
  },
  orient: {
    label: '版式切换 · 古今',
    options: [
      ['vertical', '竖', '古籍版式 · 竖排'],
      ['horizontal', '横', '今式 · 横排'],
    ],
  },
};

function preferredScript() {
  const languages = navigator.languages?.length ? navigator.languages : [navigator.language];
  return languages.some((language) => /^zh(?:-hant|-tw|-hk|-mo)(?:-|$)/i.test(language))
    ? 'tw'
    : 'cn';
}

export function PreferencesProvider({ children }) {
  const [style, setStyle] = useState(() =>
    localStorage.getItem('wwwd_style') === 'vernacular' ? 'vernacular' : 'classical',
  );
  const [orient, setOrient] = useState(() =>
    localStorage.getItem('wwwd.orient') === 'horizontal' ? 'horizontal' : 'vertical',
  );
  const [requestedScript, setScript] = useState(() => {
    try {
      return ['cn', 'tw'].includes(localStorage.getItem('wwwd.script'))
        ? localStorage.getItem('wwwd.script')
        : preferredScript();
    } catch {
      return preferredScript();
    }
  });
  const [theme, setTheme] = useState(() => {
    try {
      return ['light', 'dark', 'system'].includes(localStorage.getItem('wwwd.theme'))
        ? localStorage.getItem('wwwd.theme')
        : 'system';
    } catch {
      return 'system';
    }
  });
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      document.documentElement.dataset.studioTheme =
        theme === 'system' ? (media.matches ? 'dark' : 'light') : theme;
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
  const [converter, setConverter] = useState(null);
  const script = requestedScript === 'tw' && converter ? 'tw' : 'cn';
  const t = script === 'tw' ? converter : identity;

  useEffect(() => {
    if (requestedScript !== 'tw' || converter) return;
    let active = true;
    import('opencc-js/cn2t')
      .then(({ Converter }) => {
        if (active) setConverter(() => Converter({ from: 'cn', to: 'twp' }));
      })
      .catch(() => {
        if (active) setScript('cn');
      });
    return () => {
      active = false;
    };
  }, [requestedScript, converter]);

  useLayoutEffect(() => {
    document.body.classList.toggle('mode-vertical', orient === 'vertical');
    document.body.classList.toggle('mode-horizontal', orient === 'horizontal');
  }, [orient]);

  useEffect(() => {
    document.documentElement.lang = script === 'tw' ? 'zh-Hant' : 'zh-CN';
    document.title = t('阳明何为 · 知行合一活态门户');
  }, [script, t]);

  function select(name, value) {
    if (name === 'script') {
      setScript(value);
      try {
        localStorage.setItem('wwwd.script', value);
      } catch {}
      return;
    }
    if (name === 'theme') {
      if (!['light', 'dark', 'system'].includes(value)) return;
      setTheme(value);
      try {
        localStorage.setItem('wwwd.theme', value);
      } catch {}
      return;
    }
    if (name === 'style') setStyle(value);
    else setOrient(value);
    try {
      localStorage.setItem(name === 'style' ? 'wwwd_style' : 'wwwd.orient', value);
    } catch {
      // The selected preference still applies for this page.
    }
  }

  return (
    <Preferences.Provider value={{ style, orient, script, theme, t, select }}>
      {children}
    </Preferences.Provider>
  );
}

export function usePreferences() {
  return useContext(Preferences);
}

export function PreferenceToggle({ name }) {
  const preferences = usePreferences();
  const { t, select } = preferences;
  const { label, options } = toggles[name];
  return (
    <div className="script-toggle" id={name + 'Toggle'} role="group" aria-label={t(label)}>
      {options.map(([value, text, description]) => (
        <button
          key={value}
          {...{ ['data-' + name]: value }}
          type="button"
          className={preferences[name] === value ? 'active' : undefined}
          aria-pressed={preferences[name] === value}
          aria-label={t(description)}
          onClick={() => select(name, value)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function BookSection({ children, className, ...props }) {
  const { orient, script } = usePreferences();
  const section = useRef(null);
  const page = useRef(null);
  const [open, setOpen] = useState(false);
  const [scale, setScale] = useState(1);
  const vertical = orient === 'vertical';

  useEffect(() => {
    if (!vertical) {
      setOpen(false);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setOpen(true);
          observer.disconnect();
        }
      },
      { threshold: 0.18 },
    );
    observer.observe(section.current);
    return () => observer.disconnect();
  }, [vertical]);

  useLayoutEffect(() => {
    if (!vertical || !open) return;
    let active = true;
    function fit() {
      if (!active) return;
      const element = section.current;
      const wrapper = page.current;
      const css = getComputedStyle(element);
      const width =
        element.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
      const height =
        element.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
      if (wrapper.scrollWidth && wrapper.scrollHeight) {
        setScale(
          Math.max(0.55, Math.min(width / wrapper.scrollWidth, height / wrapper.scrollHeight, 1)),
        );
      }
    }
    const observer = new ResizeObserver(fit);
    observer.observe(section.current);
    fit();
    document.fonts.ready.then(fit);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [vertical, open, script]);

  return (
    <section
      {...props}
      ref={section}
      className={className + (vertical && open ? ' book-open' : '')}
    >
      <div
        className="book-fit"
        ref={page}
        style={vertical && scale < 0.995 ? { transform: `scale(${scale})` } : undefined}
      >
        {children}
      </div>
    </section>
  );
}

export function usePageAnimations(root) {
  useEffect(() => {
    const reveal = new IntersectionObserver(
      (entries, observer) => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting) continue;
          target.classList.add('in');
          observer.unobserve(target);
        }
      },
      { threshold: 0.12 },
    );
    const bars = new IntersectionObserver(
      (entries, observer) => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting) continue;
          target.querySelectorAll('.bar-fill').forEach((bar) =>
            bar.animate([{ width: '0%' }, { width: bar.style.width }], {
              duration: 800,
              easing: 'ease-out',
            }),
          );
          observer.unobserve(target);
        }
      },
      { threshold: 0.3 },
    );
    root.current.querySelectorAll('.reveal').forEach((element) => reveal.observe(element));
    root.current.querySelectorAll('.cultivation-panel').forEach((element) => bars.observe(element));
    return () => {
      reveal.disconnect();
      bars.disconnect();
    };
  }, [root]);
}
