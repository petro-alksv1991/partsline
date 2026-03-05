'use client';
import { useEffect } from 'react';

export default function WireSearch() {
  useEffect(() => {
    const isGlobalForm = (form: HTMLFormElement | null): form is HTMLFormElement => {
      if (!form) return false;
      return (
        form.hasAttribute('data-global-search') ||
        !!form.closest('[data-global-search]') ||
        form.id === 'site-search' ||
        form.classList.contains('global-search')
      );
    };

    const getQueryInput = (form: HTMLFormElement): HTMLInputElement | null => {
      return (
        (form.querySelector('input[name="q"], input[name="query"], input[type="search"]') as HTMLInputElement) || null
      );
    };

    const navigateTo = (val: string) => {
      const q = val.trim();
      if (!q) return;
      window.location.href = `/search?q=${encodeURIComponent(q)}`;
    };

    const onSubmit = (e: Event) => {
      const form = e.target as HTMLFormElement;
      if (!isGlobalForm(form)) return;
      const input = getQueryInput(form);
      if (!input) return;
      const val = input.value ?? '';
      if (!val.trim()) return;
      e.preventDefault();
      navigateTo(val);
    };

    // Підтримка кліку по кастомній "лупі" з атрибутом data-search-submit
    const onClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      const trigger = target.closest('[data-search-submit]') as HTMLElement | null;
      if (!trigger) return;
      const form =
        (trigger.closest('form') as HTMLFormElement | null) ||
        (document.getElementById('site-search') as HTMLFormElement | null);
      if (!isGlobalForm(form)) return;
      e.preventDefault();
      form?.requestSubmit();
    };

    document.addEventListener('submit', onSubmit, true);
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('submit', onSubmit, true);
      document.removeEventListener('click', onClick, true);
    };
  }, []);

  return null;
}