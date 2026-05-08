import { generateResumePDF, generateCoverLetterPDF } from './utils/pdf.js';
import { generateTailoredResume, generateCoverLetter, generateFormAnswers } from './utils/formFiller.js';

// ── State ─────────────────────────────────────────────────────────────────────
let currentJob     = null;
let tailoredResume = null;
let pdfBase64      = null;
let basePdfBase64  = null;
let coverLetterText = null;
let coverPdfBase64  = null;
let scannedFields   = [];   // [{label, kind, value, source}] populated by scan step

// ── Helpers ───────────────────────────────────────────────────────────────────

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function sendToTab(msg) {
  const tab = await getActiveTab();
  if (!tab) throw new Error('No active tab found.');
  try {
    return await chrome.tabs.sendMessage(tab.id, msg);
  } catch (e) {
    if (/Receiving end does not exist|Could not establish connection/i.test(e.message || '')) {
      // Content script not yet running in this tab (tab was open before extension loaded).
      // Inject it dynamically, then retry.
      try {
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
        return await chrome.tabs.sendMessage(tab.id, msg);
      } catch {
        throw new Error('Page not ready — please refresh the page and try again.');
      }
    }
    throw e;
  }
}

function setStatus(elId, textId, type, text) {
  const el = document.getElementById(elId);
  const textEl = document.getElementById(textId);
  if (!el) return;
  el.className = `status ${type} visible`;
  el.style.display = 'flex';
  if (textEl) textEl.textContent = text;
  const spinner = el.querySelector('.spinner');
  if (spinner) spinner.style.display = type === 'info' ? 'block' : 'none';
}

function clearStatus(elId) {
  const el = document.getElementById(elId);
  if (el) { el.style.display = 'none'; el.className = 'status'; }
}

async function loadSettings() {
  const data = await chrome.storage.local.get([
    'apiKey', 'firstName', 'lastName', 'headline', 'email', 'phone',
    'location', 'address', 'postcode', 'salary',
    'linkedin', 'github', 'website',
    'baseResume', 'basePdfBase64', 'basePdfFilename',
  ]);

  if (data.apiKey)     $('inp-api-key').value     = data.apiKey;
  if (data.firstName)  $('inp-first-name').value  = data.firstName;
  if (data.lastName)   $('inp-last-name').value   = data.lastName;
  if (data.headline)   $('inp-headline').value    = data.headline;
  if (data.email)      $('inp-email').value       = data.email;
  if (data.phone)      $('inp-phone').value       = data.phone;
  if (data.location)   $('inp-location').value    = data.location;
  if (data.address)    $('inp-address').value     = data.address;
  if (data.postcode)   $('inp-postcode').value    = data.postcode;
  if (data.salary)     $('inp-salary').value      = data.salary;
  if (data.linkedin)   $('inp-linkedin').value    = data.linkedin;
  if (data.github)     $('inp-github').value      = data.github;
  if (data.website)    $('inp-website').value     = data.website;
  if (data.baseResume) $('txt-base-resume').value = data.baseResume;

  if (data.basePdfBase64) {
    basePdfBase64 = data.basePdfBase64;
    const lbl = $('lbl-uploaded-file');
    lbl.textContent = `✓ Stored: ${data.basePdfFilename || 'resume.pdf'}`;
    lbl.style.display = 'block';
  }
  return data;
}

function getPersonal(data) {
  return {
    firstName:  data.firstName  || '',
    lastName:   data.lastName   || '',
    headline:   data.headline   || '',
    email:      data.email      || '',
    phone:      data.phone      || '',
    location:   data.location   || '',
    address:    data.address    || '',
    postcode:   data.postcode   || '',
    salary:     data.salary     || '',
    linkedin:   data.linkedin   || '',
    github:     data.github     || '',
    website:    data.website    || '',
    baseResume: data.baseResume || '',
  };
}

function $(id) { return document.getElementById(id); }

// ── Tab switching ─────────────────────────────────────────────────────────────

document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    $(`panel-${btn.dataset.tab}`).classList.add('active');
  });
});

// ── Job detection ─────────────────────────────────────────────────────────────

async function refreshJobInfo() {
  clearStatus('status-generate');
  try {
    const info = await sendToTab({ type: 'GET_JOB_INFO' });
    if (!info?.isJobPage) {
      $('job-meta').style.display = 'none';
      $('no-job-hint').style.display = 'block';
      currentJob = null;
      return;
    }
    currentJob = info;
    $('job-meta').style.display = 'block';
    $('no-job-hint').style.display = 'none';
    $('lbl-job-title').textContent  = info.jobTitle || '(untitled)';
    $('lbl-job-company').textContent = info.company || '';
    $('lbl-ats').textContent = info.ats.toUpperCase();
    // Only populate JD if the textarea is currently empty (don't overwrite a manual paste)
    if (!$('txt-jd').value.trim()) {
      $('txt-jd').value = info.jobDescription || '';
    }
  } catch {
    $('job-meta').style.display = 'none';
    $('no-job-hint').textContent = 'Could not reach the page. Reload the job page and try again.';
    $('no-job-hint').style.display = 'block';
  }
}

$('btn-refresh').addEventListener('click', refreshJobInfo);

$('btn-clear-jd').addEventListener('click', () => {
  $('txt-jd').value = '';
  $('job-meta').style.display = 'none';
  $('no-job-hint').style.display = 'none';
  currentJob = null;
});

chrome.tabs.onActivated.addListener(() => setTimeout(refreshJobInfo, 800));
chrome.tabs.onUpdated.addListener((_tabId, info) => {
  if (info.status === 'complete') setTimeout(refreshJobInfo, 800);
});

// ── Generate tailored resume ──────────────────────────────────────────────────

$('btn-generate').addEventListener('click', async () => {
  const btn = $('btn-generate');
  btn.disabled = true;
  $('resume-preview-wrap').style.display = 'none';
  setStatus('status-generate', 'status-generate-text', 'info', 'Reading settings…');
  $('status-generate').style.display = 'flex';

  try {
    const data = await loadSettings();
    const apiKey = data.apiKey?.trim();
    if (!apiKey) throw new Error('No API key saved. Go to Settings → OpenAI API Key.');

    const jd = $('txt-jd').value.trim();
    if (!jd) throw new Error('No job description. Auto-detect or paste one in the Job Description box.');

    const baseResume = data.baseResume?.trim();
    if (!baseResume) throw new Error('No base resume text. Go to Settings and paste your resume.');

    setStatus('status-generate', 'status-generate-text', 'info', 'Calling OpenAI API…');
    tailoredResume = await generateTailoredResume(apiKey, baseResume, jd);

    const personal = getPersonal(data);
    const previewLines = [`${personal.firstName} ${personal.lastName}`.trim(), ''];

    if (tailoredResume.summary) {
      previewLines.push('SUMMARY', tailoredResume.summary, '');
    }
    if (tailoredResume.experience?.length) {
      previewLines.push('EXPERIENCE');
      tailoredResume.experience.forEach(exp => {
        previewLines.push(`${exp.company} | ${exp.title} | ${exp.dates}`);
        (exp.bullets || []).forEach(b => previewLines.push(`  - ${b}`));
      });
      previewLines.push('');
    }
    if (tailoredResume.education?.length) {
      previewLines.push('EDUCATION');
      tailoredResume.education.forEach(edu =>
        previewLines.push(`${edu.school} | ${edu.degree} | ${edu.dates}`)
      );
    }

    $('resume-preview').textContent = previewLines.join('\n');
    $('resume-preview-wrap').style.display = 'block';

    setStatus('status-generate', 'status-generate-text', 'info', 'Generating PDF…');
    pdfBase64 = generateResumePDF(tailoredResume, personal);

    const resumeFilename = `${personal.firstName} ${personal.lastName} resume.pdf`.trim();
    const blob = b64toBlob(pdfBase64, 'application/pdf');
    $('btn-download-pdf').href     = URL.createObjectURL(blob);
    $('btn-download-pdf').download = resumeFilename;

    setStatus('status-generate', 'status-generate-text', 'success', '✓ Resume generated!');
    $('status-generate').className = 'status success visible';

  } catch (e) {
    setStatus('status-generate', 'status-generate-text', 'error', `✗ ${e.message}`);
    $('status-generate').className = 'status error visible';
  } finally {
    btn.disabled = false;
  }
});

// ── Copy resume text ──────────────────────────────────────────────────────────

$('btn-copy-resume').addEventListener('click', () => {
  navigator.clipboard.writeText($('resume-preview').textContent).then(() => {
    $('btn-copy-resume').textContent = '✓ Copied!';
    setTimeout(() => { $('btn-copy-resume').textContent = '📋 Copy'; }, 1500);
  });
});

// ── Generate cover letter ─────────────────────────────────────────────────────

$('btn-generate-cover').addEventListener('click', async () => {
  const btn = $('btn-generate-cover');
  btn.disabled = true;
  $('cover-preview-wrap').style.display = 'none';
  setStatus('status-cover', 'status-cover-text', 'info', 'Reading settings…');
  $('status-cover').style.display = 'flex';

  try {
    const data  = await loadSettings();
    const apiKey = data.apiKey?.trim();
    if (!apiKey) throw new Error('No API key saved. Go to Settings → OpenAI API Key.');

    const jd = $('txt-jd').value.trim();
    if (!jd) throw new Error('No job description. Auto-detect or paste one in the Job Description box.');

    const baseResume = data.baseResume?.trim();
    if (!baseResume) throw new Error('No base resume text. Go to Settings and paste your resume.');

    const personal = getPersonal(data);

    setStatus('status-cover', 'status-cover-text', 'info', 'Calling OpenAI API…');
    coverLetterText = await generateCoverLetter(
      apiKey, baseResume, jd,
      currentJob?.jobTitle || '',
      currentJob?.company  || '',
      personal
    );

    $('cover-preview').textContent = coverLetterText;
    $('cover-preview-wrap').style.display = 'block';

    setStatus('status-cover', 'status-cover-text', 'info', 'Generating PDF…');
    coverPdfBase64 = generateCoverLetterPDF(coverLetterText, personal);

    const blob = b64toBlob(coverPdfBase64, 'application/pdf');
    $('btn-download-cover-pdf').href = URL.createObjectURL(blob);

    setStatus('status-cover', 'status-cover-text', 'success', '✓ Cover letter generated!');
    $('status-cover').className = 'status success visible';

  } catch (e) {
    setStatus('status-cover', 'status-cover-text', 'error', `✗ ${e.message}`);
    $('status-cover').className = 'status error visible';
  } finally {
    btn.disabled = false;
  }
});

// ── Copy cover letter ─────────────────────────────────────────────────────────

$('btn-copy-cover').addEventListener('click', () => {
  navigator.clipboard.writeText($('cover-preview').textContent).then(() => {
    $('btn-copy-cover').textContent = '✓ Copied!';
    setTimeout(() => { $('btn-copy-cover').textContent = '📋 Copy'; }, 1500);
  });
});

// ── Attach resume ─────────────────────────────────────────────────────────────

$('btn-attach').addEventListener('click', async () => {
  const statusEl = $('status-attach');
  const textEl   = $('status-attach-text');

  const useBase64 = pdfBase64 || basePdfBase64;
  if (!useBase64) {
    statusEl.style.display = 'flex';
    statusEl.className = 'status error visible';
    textEl.textContent = 'Generate a tailored resume first, or upload a base PDF in Settings.';
    return;
  }

  statusEl.style.display = 'flex';
  statusEl.className = 'status info visible';
  textEl.textContent = 'Attaching…';

  try {
    const nameData = await chrome.storage.local.get(['firstName', 'lastName']);
    const filename = `${nameData.firstName || ''} ${nameData.lastName || ''} resume.pdf`.trim() || 'resume.pdf';
    const result   = await sendToTab({ type: 'ATTACH_RESUME', base64PDF: useBase64, filename });

    if (result?.ok) {
      statusEl.className = 'status success visible';
      textEl.textContent = '✓ Resume attached!';
    } else {
      throw new Error(result?.error || 'Unknown error');
    }
  } catch (e) {
    statusEl.className = 'status error visible';
    textEl.textContent = `✗ ${e.message}`;
  }
});

// ── Attach cover letter (from cover letter card) ──────────────────────────────

async function doAttachCoverLetter() {
  if (!coverPdfBase64) {
    alert('Generate a cover letter first.');
    return;
  }
  const statusEl = $('status-attach');
  const textEl   = $('status-attach-text');
  statusEl.style.display = 'flex';
  statusEl.className = 'status info visible';
  textEl.textContent = 'Attaching cover letter…';

  try {
    const result = await sendToTab({
      type: 'ATTACH_COVER_LETTER',
      base64PDF: coverPdfBase64,
      filename: 'cover_letter.pdf',
    });
    if (result?.ok) {
      statusEl.className = 'status success visible';
      textEl.textContent = '✓ Cover letter attached!';
    } else {
      throw new Error(result?.error || 'Unknown error');
    }
  } catch (e) {
    statusEl.className = 'status error visible';
    textEl.textContent = `✗ ${e.message}`;
  }
}

$('btn-attach-cover').addEventListener('click', doAttachCoverLetter);
$('btn-attach-cover-action').addEventListener('click', doAttachCoverLetter);

// ── Auto-fill: scan step ──────────────────────────────────────────────────────

$('btn-scan-fields').addEventListener('click', async () => {
  setStatus('status-fill', 'status-fill-text', 'info', 'Scanning fields…');

  try {
    const data = await chrome.storage.local.get([
      'firstName', 'lastName', 'email', 'phone',
      'location', 'address', 'postcode', 'salary',
      'linkedin', 'github', 'website',
    ]);
    const personal = getPersonal(data);

    const { fields } = await sendToTab({ type: 'GET_FORM_FIELDS' });

    if (!fields.length) {
      setStatus('status-fill', 'status-fill-text', 'error', '✗ No fillable fields found on this page.');
      return;
    }

    // Map each detected field to a profile value (or empty if unknown)
    scannedFields = fields.map(f => {
      const key   = matchFieldKey(f.label);
      const value = key ? (personal[key] || '') : '';
      return {
        label:  f.label,
        kind:   f.kind,
        value,
        source: key && personal[key] ? 'profile' : 'ai',
      };
    });

    renderFieldsPreview(scannedFields);
    clearStatus('status-fill');

  } catch (e) {
    setStatus('status-fill', 'status-fill-text', 'error', `✗ ${e.message}`);
  }
});

function renderFieldsPreview(fields) {
  const container = $('fill-fields-list');
  container.innerHTML = '';

  fields.forEach((f, i) => {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:5px;align-items:center;margin-bottom:5px';

    const lbl = document.createElement('span');
    lbl.textContent = f.label;
    lbl.title = f.label;
    lbl.style.cssText = 'flex:0 0 36%;font-size:10px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap';

    const badge = document.createElement('span');
    if (f.source === 'profile') {
      badge.textContent = 'profile';
      badge.style.cssText = 'flex:0 0 auto;font-size:9px;background:var(--green);color:#fff;padding:1px 5px;border-radius:3px';
    } else {
      badge.textContent = 'AI';
      badge.style.cssText = 'flex:0 0 auto;font-size:9px;background:#f59e0b;color:#fff;padding:1px 5px;border-radius:3px';
    }

    const inp = document.createElement('input');
    inp.type = 'text';
    inp.value = f.value;
    inp.placeholder = f.source !== 'profile' ? '(AI will answer)' : '';
    inp.dataset.idx = i;
    inp.style.cssText = 'flex:1;min-width:0;font-size:11px';

    row.appendChild(lbl);
    row.appendChild(badge);
    row.appendChild(inp);
    container.appendChild(row);
  });

  $('fill-preview').style.display = 'block';
  $('fill-scan-row').style.display = 'none';
}

// ── Auto-fill: apply step ─────────────────────────────────────────────────────

$('btn-apply-fill').addEventListener('click', async () => {
  setStatus('status-fill', 'status-fill-text', 'info', 'Preparing…');

  try {
    const data = await chrome.storage.local.get([
      'apiKey', 'firstName', 'lastName', 'email', 'phone',
      'location', 'address', 'postcode', 'salary',
      'linkedin', 'github', 'website', 'baseResume',
    ]);
    const personal = getPersonal(data);

    // Read current values from preview inputs (user may have edited them)
    const inputs = $('fill-fields-list').querySelectorAll('input[data-idx]');
    const previewValues = {};
    inputs.forEach(inp => {
      const label = scannedFields[+inp.dataset.idx]?.label;
      if (label && inp.value.trim()) previewValues[label] = inp.value.trim();
    });

    // Find fields still empty that need AI
    const needsAI = scannedFields
      .filter(f => !previewValues[f.label])
      .map(f => f.label);

    let aiAnswers = { ...previewValues };

    if (needsAI.length && data.apiKey) {
      setStatus('status-fill', 'status-fill-text', 'info', `Getting AI answers for ${needsAI.length} field(s)…`);
      const fresh = await generateFormAnswers(
        data.apiKey, needsAI, personal,
        currentJob?.jobTitle || '',
        currentJob?.company  || '',
        $('txt-jd').value || currentJob?.jobDescription || ''
      );
      Object.assign(aiAnswers, fresh);

      // Update preview inputs with AI values
      inputs.forEach(inp => {
        const label = scannedFields[+inp.dataset.idx]?.label;
        if (label && !inp.value.trim() && aiAnswers[label]) {
          inp.value = aiAnswers[label];
          inp.style.background = '#fffbeb'; // highlight AI-filled
        }
      });
    }

    setStatus('status-fill', 'status-fill-text', 'info', 'Filling form…');
    const result = await sendToTab({ type: 'FILL_FORM', personal, aiAnswers });

    setStatus('status-fill', 'status-fill-text', 'success', `✓ Filled ${result?.filled?.length ?? 0} field(s).`);
    $('status-fill').className = 'status success visible';

  } catch (e) {
    setStatus('status-fill', 'status-fill-text', 'error', `✗ ${e.message}`);
    $('status-fill').className = 'status error visible';
  }
});

// ── Auto-fill: re-scan ────────────────────────────────────────────────────────

$('btn-rescan').addEventListener('click', () => {
  scannedFields = [];
  $('fill-preview').style.display = 'none';
  $('fill-scan-row').style.display = 'flex';
  clearStatus('status-fill');
  $('btn-scan-fields').click();
});

// ── Settings: save ────────────────────────────────────────────────────────────

$('btn-save-settings').addEventListener('click', async () => {
  const statusEl = $('status-settings');
  statusEl.style.display = 'flex';
  statusEl.className = 'status info visible';
  statusEl.textContent = 'Saving…';

  const payload = {
    apiKey:     $('inp-api-key').value.trim(),
    firstName:  $('inp-first-name').value.trim(),
    lastName:   $('inp-last-name').value.trim(),
    headline:   $('inp-headline').value.trim(),
    email:      $('inp-email').value.trim(),
    phone:      $('inp-phone').value.trim(),
    location:   $('inp-location').value.trim(),
    address:    $('inp-address').value.trim(),
    postcode:   $('inp-postcode').value.trim(),
    salary:     $('inp-salary').value.trim(),
    linkedin:   $('inp-linkedin').value.trim(),
    github:     $('inp-github').value.trim(),
    website:    $('inp-website').value.trim(),
    baseResume: $('txt-base-resume').value.trim(),
  };

  const fileInput = $('inp-resume-upload');
  if (fileInput.files[0]) {
    try {
      const b64 = await fileToBase64(fileInput.files[0]);
      payload.basePdfBase64    = b64;
      payload.basePdfFilename  = fileInput.files[0].name;
      basePdfBase64 = b64;
      const lbl = $('lbl-uploaded-file');
      lbl.textContent = `✓ Stored: ${fileInput.files[0].name}`;
      lbl.style.display = 'block';
    } catch (e) {
      statusEl.className = 'status error visible';
      statusEl.textContent = `✗ PDF read error: ${e.message}`;
      return;
    }
  }

  await chrome.storage.local.set(payload);
  statusEl.className = 'status success visible';
  statusEl.textContent = '✓ Settings saved!';
  setTimeout(() => { statusEl.style.display = 'none'; }, 2500);
});

// ── Utility: field key matcher (mirrors content.js logic) ─────────────────────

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

// ── Utility: file → base64 ────────────────────────────────────────────────────

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

// ── Utility: base64 → Blob ────────────────────────────────────────────────────

function b64toBlob(b64, mimeType) {
  const binary = atob(b64);
  const bytes  = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mimeType });
}

// ── Init ──────────────────────────────────────────────────────────────────────

loadSettings();
setTimeout(refreshJobInfo, 400);
