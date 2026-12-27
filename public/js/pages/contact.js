import { clear, el } from '../dom.js';
import { onLangChange, pickLang, t } from '../i18n.js';
import { bootstrapPage, getSiteState, renderInquiryForm } from '../layout.js';

function render() {
  const { settings } = getSiteState();
  const host = document.getElementById('contact-cards');
  clear(host);

  const infoItems = [
    { label: t('office_address'), value: pickLang(settings, 'address') },
    { label: t('trial_ground_label'), value: pickLang(settings, 'trial_ground') },
    { label: t('about_owner_label'), value: settings.owner_name },
    { label: t('office_hours'), value: pickLang(settings, 'office_hours') },
  ];

  host.appendChild(
    el('article', { className: 'card', style: 'padding:1.5rem;' }, [
      el('div', { className: 'form-grid' }, [
        ...infoItems.map((i) => el('div', {}, [
          el('div', { className: 'fact-label', text: i.label }),
          el('div', { className: 'fact-value', text: i.value }),
        ])),
        el('div', {}, [
          el('div', { className: 'fact-label', text: t('fact_phone') }),
          el('div', { className: 'fact-value tabular' }, [
            el('a', { href: `tel:${settings.phone_primary}`, text: settings.phone_primary }),
            el('span', { text: ' · ' }),
            el('a', { href: `tel:${settings.phone_secondary}`, text: settings.phone_secondary }),
          ]),
        ]),
        el('div', {}, [
          el('div', { className: 'fact-label', text: 'Email' }),
          el('div', { className: 'fact-value' }, [
            el('a', { href: `mailto:${settings.email}`, text: settings.email }),
          ]),
        ]),
      ]),
      pickLang(settings, 'office_notice')
        ? el('div', { className: 'alert alert-warn mt-3', text: pickLang(settings, 'office_notice') })
        : null,
    ])
  );

  const params = new URLSearchParams(window.location.search);
  renderInquiryForm(
    document.getElementById('contact-inquiry-form'),
    params.get('category') || '',
    params.get('vehicle') || ''
  );
}

(async () => {
  await bootstrapPage('contact');
  render();
  onLangChange(render);
})();
