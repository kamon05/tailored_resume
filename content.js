(function () {
  'use strict';

  // ─── Job / ATS Detection ───────────────────────────────────────────────────

  function detectJobPage() {
    const result = {
      isJobPage: false,
      ats: 'generic',
      jobTitle: '',
      company: '',
      jobDescription: '',
      hasForm: false,
    };

    // ── Greenhouse ──
    const ghDesc  = document.querySelector('.job__description, .job-post-container .body');
    const ghTitle = document.querySelector('.job__title h1, h1.section-header--large');
    const ghForm  = document.querySelector('#application-form');
    if (ghDesc || ghForm) {
      result.isJobPage = true;
      result.ats = 'greenhouse';
      result.jobDescription = (ghDesc || document.querySelector('.job-post-container'))?.innerText?.trim() || '';
      result.jobTitle = ghTitle?.innerText?.trim() || document.title;
      result.hasForm = !!ghForm;
      const canon = document.querySelector('link[rel="canonical"]');
      const m = canon?.href.match(/greenhouse\.io\/([^/?]+)/);
      if (m) result.company = m[1].replace(/-/g, ' ');
      return result;
    }

    // ── LinkedIn ──
    const liTitle = document.querySelector(
      '.job-details-jobs-unified-top-card__job-title h1, ' +
      '.job-details-jobs-unified-top-card__job-title h2, ' +
      '.jobs-unified-top-card__job-title h1'
    );
    const liDesc = document.querySelector(
      '#job-details, .jobs-description-content__text, .jobs-box__html-content, ' +
      '.jobs-description__content'
    );
    const liPanel = document.querySelector('.jobs-search__job-details, .jobs-search-two-pane__details');
    if (liTitle || liDesc || liPanel) {
      result.isJobPage = true;
      result.ats = 'linkedin';
      result.jobTitle = liTitle?.innerText?.trim() || document.title;
      result.company = document.querySelector(
        '.job-details-jobs-unified-top-card__company-name a, ' +
        '.jobs-unified-top-card__company-name a'
      )?.innerText?.trim() || '';
      result.jobDescription = (liDesc || liPanel)?.innerText?.trim() || '';
      result.hasForm = false;
      return result;
    }

    // ── Lever ──
    const leverDesc = document.querySelector('.posting-description, [data-qa="posting-description"]');
    const leverForm = document.querySelector('form.application-form, #application-form');
    if (leverDesc || leverForm) {
      result.isJobPage = true;
      result.ats = 'lever';
      result.jobDescription = leverDesc?.innerText?.trim() || '';
      result.jobTitle = document.querySelector('h1, .posting-headline h2')?.innerText?.trim() || document.title;
      result.hasForm = !!leverForm;
      return result;
    }

    // ── Workday ──
    const wdTitle = document.querySelector('[data-automation-id="jobPostingHeader"]');
    if (wdTitle) {
      result.isJobPage = true;
      result.ats = 'workday';
      result.jobTitle = wdTitle.innerText.trim();
      result.jobDescription = document.querySelector('[data-automation-id="jobPostingDescription"]')?.innerText?.trim() || '';
      result.hasForm = true;
      return result;
    }

    // ── Generic: page with a resume file input ──
    const resumeInput = document.querySelector(
      'input[type="file"][id*="resume"], input[type="file"][name*="resume"], input[type="file"][accept*=".pdf"]'
    );
    if (resumeInput) {
      result.isJobPage = true;
      result.hasForm = true;
      result.jobTitle = document.title;
      const main = document.querySelector('main, article, [role="main"]');
      result.jobDescription = (main || document.body).innerText.slice(0, 5000);
      return result;
    }

    return result;
  }

  // ─── Label Resolution ─────────────────────────────────────────────────────
  // Try every strategy in priority order; return the first non-empty string.

  function getLabelText(el) {
    // 1. aria-label
    const ariaLabel = el.getAttribute('aria-label');
    if (ariaLabel?.trim()) return ariaLabel.replace(/\s*\*\s*$/, '').trim();

    // 2. <label for="id">
    if (el.id) {
      try {
        const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (lbl?.innerText?.trim()) return lbl.innerText.replace(/\s*\*\s*$/, '').trim();
      } catch { /* CSS.escape not available in all contexts */ }
    }

    // 3. aria-labelledby (collect all referenced element texts)
    const lblById = el.getAttribute('aria-labelledby');
    if (lblById) {
      const text = lblById.split(/\s+/)
        .map(id => document.getElementById(id)?.innerText?.trim())
        .filter(Boolean)
        .join(' ');
      if (text) return text.replace(/\s*\*\s*$/, '').trim();
    }

    // 4. Wrapping <label>
    const parentLabel = el.closest('label');
    if (parentLabel?.innerText?.trim()) return parentLabel.innerText.replace(/\s*\*\s*$/, '').trim();

    // 5. Immediately preceding sibling that looks like a label
    const prev = el.previousElementSibling;
    if (prev && /^(LABEL|SPAN|P|DIV|LEGEND|DT)$/.test(prev.tagName) && prev.innerText?.trim()) {
      return prev.innerText.replace(/\s*\*\s*$/, '').trim();
    }

    // 6. Parent's immediately preceding sibling (input wrapped in a div)
    const parentPrev = el.parentElement?.previousElementSibling;
    if (parentPrev && /^(LABEL|SPAN|P|DIV|LEGEND|DT)$/.test(parentPrev.tagName) && parentPrev.innerText?.trim()) {
      const t = parentPrev.innerText.trim();
      // Only use it if it's short enough to be a label (not a paragraph of body text)
      if (t.length < 120) return t.replace(/\s*\*\s*$/, '').trim();
    }

    // 7. Nearest ancestor that has a role=group / fieldset legend
    const fieldset = el.closest('fieldset');
    if (fieldset) {
      const legend = fieldset.querySelector('legend');
      if (legend?.innerText?.trim()) return legend.innerText.replace(/\s*\*\s*$/, '').trim();
    }

    // 8. placeholder
    if (el.placeholder?.trim()) return el.placeholder.trim();

    // 9. name attribute — humanize camelCase / snake_case / kebab-case
    if (el.name?.trim()) {
      return el.name
        .replace(/[_\-]/g, ' ')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .trim();
    }

    return '';
  }

  // ─── Field Key Matching ───────────────────────────────────────────────────

  function matchFieldKey(label) {
    const t = (label || '').toLowerCase();
    if (/first\s*name/.test(t)) return 'firstName';
    if (/last\s*name|surname/.test(t)) return 'lastName';
    if (/preferred.*name/.test(t)) return 'preferredName';
    if (/\bemail/.test(t)) return 'email';
    if (/\bphone|mobile|telephone/.test(t)) return 'phone';
    if (/linkedin/.test(t)) return 'linkedin';
    if (/github/.test(t)) return 'github';
    if (/portfolio|personal.*website/.test(t)) return 'website';
    if (/city|location|closest.*city/.test(t)) return 'location';
    if (/post\s*code|postal\s*code|\bzip/.test(t)) return 'postcode';
    if (/\baddress/.test(t)) return 'address';
    if (/salary|compensation|pay\s*expect|expected.*pay|remuneration/.test(t)) return 'salary';
    return null;
  }

  // ─── Field Collection ─────────────────────────────────────────────────────
  // Searches the entire document — no restriction to <form> elements.
  // Skips nav / header / footer to avoid catching search boxes.

  const SKIP_INPUT_TYPES = new Set([
    'hidden', 'file', 'submit', 'button', 'reset', 'image',
    'checkbox', 'radio', 'search', 'range', 'color',
  ]);
  const SKIP_CONTAINER_SEL = 'nav, header, footer, [role="navigation"], [role="banner"], [role="search"], [role="toolbar"]';

  function collectFormFields() {
    const fields  = [];
    const seenEls = new WeakSet(); // deduplicate by element reference

    function isVisible(el) {
      const s = window.getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden') return false;
      // Skip React Select / custom-select hidden value shims
      if (parseFloat(s.opacity) < 0.1 && parseFloat(s.width) < 10) return false;
      if (parseFloat(s.width) < 4) return false;
      return true;
    }

    function tryAdd(el, kindOverride) {
      if (seenEls.has(el)) return;
      if (!isVisible(el)) return;
      if (el.closest(SKIP_CONTAINER_SEL)) return;

      const label = getLabelText(el);
      if (!label) return;

      seenEls.add(el);

      let kind = kindOverride;
      if (!kind) {
        if (el.tagName === 'SELECT') {
          kind = 'native-select';
        } else if (
          el.getAttribute('role') === 'combobox' ||
          el.getAttribute('aria-haspopup') === 'listbox' ||
          el.getAttribute('aria-haspopup') === 'true'
        ) {
          kind = 'combobox';
        } else {
          kind = 'text';
        }
      }

      fields.push({ element: el, label, kind });
    }

    // ── All standard inputs, textareas, selects ──
    document.querySelectorAll('input, textarea, select').forEach((el) => {
      const t = (el.type || '').toLowerCase();
      if (SKIP_INPUT_TYPES.has(t)) return;
      // Skip combobox-role inputs handled separately below
      if (el.tagName === 'INPUT' && el.getAttribute('role') === 'combobox') return;
      tryAdd(el);
    });

    // ── input[role="combobox"] — React Select visible inputs ──
    document.querySelectorAll('input[role="combobox"]').forEach((el) => {
      // The shim input React Select uses to hold the hidden value is very narrow
      const s = window.getComputedStyle(el);
      if (parseFloat(s.width) < 10) return;
      tryAdd(el, 'combobox');
    });

    // ── Non-input comboboxes: div/button/span with role="combobox" or aria-haspopup="listbox" ──
    document.querySelectorAll(
      'div[role="combobox"], button[role="combobox"], span[role="combobox"], ' +
      'div[aria-haspopup="listbox"], button[aria-haspopup="listbox"]'
    ).forEach((el) => tryAdd(el, 'combobox'));

    return fields;
  }

  // ─── Field Filling ────────────────────────────────────────────────────────

  function fillTextField(el, value) {
    // If it's a non-input wrapper (div combobox etc.) find the inner input first
    let target = el;
    if (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA' && el.tagName !== 'SELECT') {
      target = el.querySelector('input, textarea') || el;
    }

    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
      const proto  = target.tagName === 'TEXTAREA'
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(target, value);
      else target.value = value;

      target.dispatchEvent(new Event('input',  { bubbles: true }));
      target.dispatchEvent(new Event('change', { bubbles: true }));
      target.dispatchEvent(new Event('blur',   { bubbles: true }));
    }
  }

  function fillNativeSelect(el, value) {
    const target = value.toLowerCase();
    for (const opt of el.options) {
      if (opt.text.toLowerCase().includes(target) || opt.value.toLowerCase().includes(target)) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value')?.set;
        if (setter) setter.call(el, opt.value);
        else el.value = opt.value;
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
    }
    return false;
  }

  // ─── Form Fill Orchestration ──────────────────────────────────────────────

  function fillForm(personal, aiAnswers) {
    const fields = collectFormFields();
    const filled = [];

    for (const field of fields) {
      const key = matchFieldKey(field.label);
      // aiAnswers (includes user-edited preview values) take priority over profile data
      const value = aiAnswers?.[field.label] || (key && personal[key]) || null;
      if (!value) continue;

      if (field.kind === 'native-select') {
        if (fillNativeSelect(field.element, value)) filled.push(field.label);
      } else {
        fillTextField(field.element, value);
        filled.push(field.label);
      }
    }

    return filled;
  }

  // ─── File Attachment ──────────────────────────────────────────────────────

  function attachFile(selector, base64Data, filename, mimeType) {
    const input = document.querySelector(selector);
    if (!input) return { error: `No file input found for: ${selector}` };
    try {
      const binary = atob(base64Data);
      const bytes  = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const file = new File([new Blob([bytes], { type: mimeType })], filename, { type: mimeType });
      const dt   = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      input.dispatchEvent(new Event('input',  { bubbles: true }));
      return { ok: true };
    } catch (e) {
      return { error: e.message };
    }
  }

  // ─── Message Handler ──────────────────────────────────────────────────────

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === 'GET_JOB_INFO') {
      sendResponse(detectJobPage());
      return;
    }

    if (msg.type === 'FILL_FORM') {
      try {
        sendResponse({ ok: true, filled: fillForm(msg.personal, msg.aiAnswers) });
      } catch (e) {
        sendResponse({ ok: false, error: e.message });
      }
      return;
    }

    if (msg.type === 'ATTACH_RESUME') {
      sendResponse(attachFile(
        'input[type="file"][id*="resume"], input[type="file"][name*="resume"], input[type="file"][accept*=".pdf"]',
        msg.base64PDF, msg.filename || 'resume.pdf', 'application/pdf'
      ));
      return;
    }

    if (msg.type === 'ATTACH_COVER_LETTER') {
      sendResponse(attachFile(
        'input[type="file"][id*="cover"], input[type="file"][name*="cover"]',
        msg.base64PDF, msg.filename || 'cover_letter.pdf', 'application/pdf'
      ));
      return;
    }

    if (msg.type === 'GET_FORM_FIELDS') {
      sendResponse({
        fields: collectFormFields().map(f => ({
          label: f.label,
          kind:  f.kind,
          id:    f.element.id,
        })),
      });
      return;
    }
  });
})();
