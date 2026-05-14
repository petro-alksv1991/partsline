'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { applyGoogleTranslateFix } from '@/utils/common/apply-google-translate';
applyGoogleTranslateFix();

export default function PrefillFromAccount() {
  const pathname = usePathname();

  useEffect(() => {
    let cancelled = false;

    let data: any = null;
    let debounceTimer: any = null;
    let attempts = 0;
    const MAX_ATTEMPTS = 24; // більше спроб, щоб упіймати пізнє монтування/SPA переходи

    const namesMap: Record<string, string[]> = {
      firstName: ['firstName', 'prenom', 'first_name'],
      lastName:  ['lastName', 'nom', 'last_name'],
      email:     ['email', 'customerEmail'],
      phone:     ['phone', 'customerPhone', 'tel', 'telephone'],
      companyName: ['companyName', 'company', 'entreprise'],
      vatNumber:   ['vatNumber', 'vat', 'tva', 'tvaintra', 'n_tva'],
      line1:     ['line1', 'street', 'address1', 'adresse', 'rue'],
      city:      ['city', 'ville'],
      zip:       ['zip', 'postalCode', 'codePostal', 'postcode'],
      country:   ['country', 'Pays'],
    };

    // Відповідність за текстом label (FR/UA/EN)
    const labelLexicon: Record<string, string[]> = {
      firstName: ['prénom', 'ім’я', "ім'я", 'first name'],
      lastName:  ['nom de famille', 'прізвище', 'last name', 'nom'],
      email:     ['e-mail', 'email', 'адреса e-mail', 'adresse e-mail'],
      phone:     ['téléphone', 'телефон', 'phone'],
      companyName: ['nom de la compagnie', 'компанія', 'company name', 'entreprise'],
      vatNumber:   ['n° tva', 'numéro de tva', 'tva', 'vat', 'пдв'],
      line1:     ['adresse', 'rue', 'вулиця', 'адреса', 'address', 'street'],
      city:      ['ville', 'місто', 'city'],
      zip:       ['code postal', 'поштовий індекс', 'zip', 'postal code'],
      country:   ['pays', 'країна', 'country'],
    };

    const normalize = (s: string) =>
      s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}+/gu, '').trim();

    const scheduleFill = () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(applyFill, 180);
    };

    const setIfEmptyByName = (names: string[], val?: string | null) => {
      if (val == null || val === '') return false;
      for (const name of names) {
        const el = document.querySelector<
          HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
        >(`[name="${name}"]`);
        if (!el) continue;
        if (el.tagName === 'SELECT') {
          const sel = el as HTMLSelectElement;
          if (!sel.value) {
            sel.value = String(val);
            sel.dispatchEvent(new Event('input', { bubbles: true }));
            sel.dispatchEvent(new Event('change', { bubbles: true }));
            return true;
          }
          continue;
        }
        const input = el as HTMLInputElement | HTMLTextAreaElement;
        if (!('value' in input) || input.value === '') {
          input.value = String(val);
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        }
      }
      return false;
    };

    const queryInputByLabel = (
      key: string
    ): HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null => {
      const candidates = labelLexicon[key] || [];
      const labels = Array.from(document.querySelectorAll('label')) as HTMLLabelElement[];
      for (const lbl of labels) {
        const text = normalize(lbl.textContent || '');
        for (const cand of candidates) {
          if (text.includes(normalize(cand))) {
            // for/id зв’язка
            const forId = lbl.getAttribute('for');
            if (forId) {
              const byFor = document.getElementById(forId) as any;
              if (
                byFor &&
                (byFor.tagName === 'INPUT' ||
                  byFor.tagName === 'TEXTAREA' ||
                  byFor.tagName === 'SELECT')
              ) {
                return byFor;
              }
            }
            // або найближчий input/textarea/select поруч
            const sibling = lbl.parentElement?.querySelector(
              'input,textarea,select'
            ) as any;
            if (sibling) return sibling;
          }
        }
      }
      return null;
    };

    const setIfEmptyByLabel = (key: string, val?: string | null) => {
      if (val == null || val === '') return false;
      const el = queryInputByLabel(key);
      if (!el) return false;
      if (el.tagName === 'SELECT') {
        const sel = el as HTMLSelectElement;
        if (!sel.value) {
          sel.value = String(val);
          sel.dispatchEvent(new Event('input', { bubbles: true }));
          sel.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        }
        return false;
      }
      const input = el as HTMLInputElement | HTMLTextAreaElement;
      if (!('value' in input) || input.value === '') {
        input.value = String(val);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
      return false;
    };

    const applyFill = () => {
      if (cancelled || !data) return;
      attempts++;

      const candidates: Record<string, string | undefined | null> = {
        firstName: data.user?.firstName,
        lastName: data.user?.lastName,
        email: data.user?.email,
        phone: data.user?.phone,
        companyName: data.user?.companyName,
        vatNumber: data.user?.vatNumber,
        line1: data.address?.line1,
        city: data.address?.city,
        zip: data.address?.zip,
        country: data.address?.country,
      };

      // 1) За атрибутом name
      Object.entries(namesMap).forEach(([key, names]) => {
        setIfEmptyByName(names, candidates[key as keyof typeof candidates]);
      });
      // 2) За текстом label
      Object.keys(labelLexicon).forEach((key) => {
        setIfEmptyByLabel(key, candidates[key as keyof typeof candidates]);
      });

      if (attempts < MAX_ATTEMPTS) {
        setTimeout(scheduleFill, 380);
      }
    };

    const observer = new MutationObserver(() => scheduleFill());

    (async () => {
      try {
        const res = await fetch('/api/account/me', { cache: 'no-store' });
        const json = await res.json();
        if (!res.ok || !json?.ok) return;
        data = json;
        scheduleFill();
        observer.observe(document.body, { childList: true, subtree: true });
      } catch {
        // ignore
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(debounceTimer);
      observer.disconnect();
    };
  }, [pathname]);

  return null;
}