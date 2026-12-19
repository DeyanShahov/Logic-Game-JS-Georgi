'use strict';

// ============================================================
// Тъмна/светла тема за цялата платформа.
// Базата е ТЪМНА (токентите в :root на base.css) — страниците се
// рендерират тъмни дори без JS. Тук се прилага само изборът на
// играча: записан „light“ слага data-theme="light" override-а.
// Скриптът се зарежда в <head>, за да няма flash при зареждане.
// ============================================================

(function () {
  const KEY = 'theme';
  const root = document.documentElement;

  function readSaved() {
    try {
      return localStorage.getItem(KEY) === 'light' ? 'light' : null;
    } catch (e) {
      return null; // поверителен режим / пълно хранилище
    }
  }

  function apply(theme) {
    if (theme === 'light') root.setAttribute('data-theme', 'light');
    else root.removeAttribute('data-theme'); // тъмната тема е базата
  }

  apply(readSaved()); // приложението е веднага, докато документът се билдва

  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btn-theme');
    if (!btn) return;

    function sync() {
      const light = root.hasAttribute('data-theme');
      btn.textContent = light ? '🌙' : '☀️';
      btn.setAttribute('aria-pressed', String(light));
      btn.setAttribute(
        'aria-label',
        light ? 'Смени на тъмна тема' : 'Смени на светла тема'
      );
    }

    sync();

    btn.addEventListener('click', () => {
      const toLight = !root.hasAttribute('data-theme');
      apply(toLight ? 'light' : 'dark');
      try { localStorage.setItem(KEY, toLight ? 'light' : 'dark'); } catch (e) { /* играта продължава */ }
      sync();
    });
  });
})();