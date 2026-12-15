/* ==========================================================================
   VAHI-Kernel — Site Interactions
   ========================================================================== */

(function() {
  'use strict';

  // --- Theme Toggle ---
  const THEME_KEY = 'vahi-kernel-theme';

  function syncThemeColor() {
    const meta = document.getElementById('themeColorMeta');
    if (!meta) return;
    const theme = document.documentElement.getAttribute('data-theme');
    meta.setAttribute('content', theme === 'dark' ? '#0b0f17' : '#ffffff');
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    syncThemeColor();
  }

  function initTheme() {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored) {
      applyTheme(stored);
      return;
    }
    applyTheme(window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  }

  function toggleTheme() {
    const html = document.documentElement;
    const current = html.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    localStorage.setItem(THEME_KEY, next);
  }

  function setupThemeToggle() {
    const themeToggle = document.getElementById('themeToggle');
    if (!themeToggle) return;

    themeToggle.addEventListener('click', toggleTheme);

    themeToggle.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleTheme();
      }
    });
  }

  // Listen for system theme changes (only if user hasn't set a preference)
  const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
  const onSchemeChange = (e) => {
    if (!localStorage.getItem(THEME_KEY)) {
      applyTheme(e.matches ? 'dark' : 'light');
    }
  };
  if (mediaQuery.addEventListener) {
    mediaQuery.addEventListener('change', onSchemeChange);
  } else if (mediaQuery.addListener) {
    mediaQuery.addListener(onSchemeChange);
  }

  // --- Smooth Scroll Offset for Sticky Header ---
  function getHeaderHeight() {
    const header = document.querySelector('.header');
    return header ? header.offsetHeight : 72;
  }

  function setupSmoothScroll() {
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
      anchor.addEventListener('click', function(e) {
        const targetId = this.getAttribute('href');
        if (targetId === '#') return;

        const target = document.querySelector(targetId);
        if (target) {
          e.preventDefault();
          const headerHeight = getHeaderHeight();
          const targetPosition = target.getBoundingClientRect().top + window.pageYOffset - headerHeight;
          window.scrollTo({ top: targetPosition, behavior: 'smooth' });

          // Update URL without jumping
          history.pushState(null, '', targetId);
        }
      });
    });
  }

  // --- Reveal Animations (CSS-based, JS only adds class) ---
  function setupRevealAnimations() {
    const revealElements = document.querySelectorAll('.status-column, .crate-item, .phase, .verify-block');

    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // No animations if reduced motion or no IntersectionObserver
      revealElements.forEach(el => el.classList.add('is-visible'));
      return;
    }

    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });

    revealElements.forEach(el => {
      el.classList.add('reveal');
      revealObserver.observe(el);
    });
  }

  // --- Copy Code Blocks ---
  function setupCodeCopy() {
    const copySVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"></path></svg>';
    const checkSVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';

    document.querySelectorAll('.code-content code').forEach(block => {
      const wrapper = block.closest('.code-content');
      if (!wrapper) return;

      // Add copy button
      const copyBtn = document.createElement('button');
      copyBtn.className = 'copy-btn';
      copyBtn.setAttribute('aria-label', 'Copy code');
      copyBtn.innerHTML = copySVG;

      // Use CSS classes instead of inline styles for theme support
      copyBtn.style.cssText = `
        position: absolute;
        top: 8px;
        right: 8px;
        padding: 6px;
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-sm);
        background: var(--bg-elevated);
        color: var(--fg-muted);
        cursor: pointer;
        opacity: 0;
        transition: opacity var(--transition-fast), color var(--transition-fast), border-color var(--transition-fast);
      `;

      wrapper.style.position = 'relative';
      wrapper.appendChild(copyBtn);

      const showCopy = () => { copyBtn.style.opacity = '1'; };
      const hideCopy = () => {
        if (document.activeElement !== copyBtn && !wrapper.matches(':hover')) {
          copyBtn.style.opacity = '0';
        }
      };

      wrapper.addEventListener('mouseenter', showCopy);
      wrapper.addEventListener('mouseleave', hideCopy);
      copyBtn.addEventListener('focus', showCopy);
      copyBtn.addEventListener('blur', hideCopy);

      copyBtn.addEventListener('click', async () => {
        const text = block.textContent;
        if (!navigator.clipboard || !text.trim()) return;

        try {
          await navigator.clipboard.writeText(text);
          copyBtn.innerHTML = checkSVG;
          copyBtn.classList.add('copied');
          setTimeout(() => {
            copyBtn.innerHTML = copySVG;
            copyBtn.classList.remove('copied');
          }, 1500);
        } catch (err) {
          // Silent fail - clipboard API may be blocked
        }
      });

    });
  }

  // --- Initialize ---
  function init() {
    initTheme();
    setupThemeToggle();
    setupSmoothScroll();
    setupRevealAnimations();
    setupCodeCopy();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();