import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiRequest } from '../api/client';
import { farmerRegistrationTranslations, type RegistrationLanguage, type RegistrationTranslationKey } from '../i18n/farmerRegistration';

type FarmType = 'Boiler' | 'Layer' | 'Integration';
type RegistrationForm = {
  farmerName: string;
  phoneNumber: string;
  whatsappNumber: string;
  email: string;
  stateId: string;
  districtId: string;
  mandalId: string;
  village: string;
  farmStatus: '' | 'existing' | 'planning';
  farmType: FarmType | '';
  farmCategory: '' | 'Open Shed' | 'EC Shed';
  capacity: string;
  timeline: string;
  confirmed: boolean;
};
type Errors = Partial<Record<keyof RegistrationForm, RegistrationTranslationKey>>;
type LocationDataset = {
  states: { id: string; name: string; 'State or UT': string }[];
  districts: { id: string; name: string; stateId: string }[];
  blocks: { id: string; name: string; districtId: string }[];
};

const initialForm: RegistrationForm = {
  farmerName: '', phoneNumber: '', whatsappNumber: '', email: '', stateId: '', districtId: '', mandalId: '', village: '',
  farmStatus: '', farmType: '', farmCategory: '', capacity: '', timeline: '', confirmed: false,
};
const timelines = ['Within 1 Month', 'Within 2 Months', 'Within 3 Months', 'Within 6 Months', 'Within 12 Months', 'After 12 Months'];
function validate(form: RegistrationForm): Errors {
  const errors: Errors = {};
  if (!form.farmerName.trim()) errors.farmerName = 'errorFarmerName';
  if (!/^\d{10}$/.test(form.phoneNumber)) errors.phoneNumber = 'errorPhone';
  if (form.whatsappNumber && !/^\d{10}$/.test(form.whatsappNumber)) errors.whatsappNumber = 'errorWhatsapp';
  if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errors.email = 'errorEmail';
  if (!form.stateId) errors.stateId = 'errorState';
  if (!form.districtId) errors.districtId = 'errorDistrict';
  if (!form.mandalId) errors.mandalId = 'errorMandal';
  if (!form.village.trim()) errors.village = 'errorVillage';
  if (!form.farmStatus) errors.farmStatus = 'errorFarmStatus';
  if (form.farmStatus && !form.farmType) errors.farmType = 'errorFarmType';
  if (form.farmType === 'Boiler' && !form.farmCategory) errors.farmCategory = 'errorFarmCategory';
  if (form.farmStatus && (!/^\d+$/.test(form.capacity) || Number(form.capacity) <= 0)) errors.capacity = 'errorCapacity';
  if (form.farmStatus === 'planning' && !form.timeline) errors.timeline = 'errorTimeline';
  if (!form.confirmed) errors.confirmed = 'errorConfirmation';
  return errors;
}

function Required({ label }: { label: string }) { return <span className="required-mark" aria-label={label}>*</span>; }

function translateBackendError(message: string): RegistrationTranslationKey {
  const value = message.toLowerCase();
  if (value.includes('phone number is already registered')) return 'duplicatePhone';
  if (value.includes('whatsapp number is already registered')) return 'duplicateWhatsapp';
  if (value.includes('email address is already registered')) return 'duplicateEmail';
  if (value.includes('state, district') || value.includes('location directory')) return 'locationMismatch';
  if (value.includes('capacity')) return 'errorCapacity';
  if (value.includes('shed type')) return 'errorFarmCategory';
  if (value.includes('planning timeline')) return 'errorTimeline';
  if (value.includes('email')) return 'errorEmail';
  return 'registrationError';
}

function serverFieldError(field: string): keyof RegistrationForm | undefined {
  const key = field.split('.').at(-1);
  const aliases: Record<string, keyof RegistrationForm> = { farmerName: 'farmerName', stateId: 'stateId', districtId: 'districtId', mandalId: 'mandalId', village: 'village', farmingExperience: 'farmStatus', farmType: 'farmType', shedType: 'farmCategory', capacity: 'capacity', planningTimeline: 'timeline', confirmationAccepted: 'confirmed' };
  if (key === 'confirmationAccepted') return aliases[key];
  return key && key in aliases ? aliases[key] : undefined;
}

export function FarmerRegistrationPage() {
  const [language, setLanguage] = useState<RegistrationLanguage>(() => {
    try { return localStorage.getItem('farmer-registration-language') === 'te' ? 'te' : 'en'; } catch { return 'en'; }
  });
  const t = farmerRegistrationTranslations[language];
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<Partial<Record<keyof RegistrationForm, boolean>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; messageKey: RegistrationTranslationKey } | null>(null);
  const [dataset, setDataset] = useState<LocationDataset | null>(null);
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [locationsError, setLocationsError] = useState(false);
  const [registrationResult, setRegistrationResult] = useState<{ farmerId: string; whatsappStatus: 'sent' | 'not_configured' | 'failed' | 'skipped' } | null>(null);

  function changeLanguage(nextLanguage: RegistrationLanguage) {
    setLanguage(nextLanguage);
    try { localStorage.setItem('farmer-registration-language', nextLanguage); } catch { /* Keep the current choice for this page session. */ }
  }

  useEffect(() => {
    let active = true;
    fetch('/indiaLocations.json')
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json() as Promise<LocationDataset>;
      })
      .then((data) => { if (active) { setDataset(data); setLocationsLoading(false); } })
      .catch(() => { if (active) { setLocationsError(true); setLocationsLoading(false); } });
    return () => { active = false; };
  }, []);

  const districts = useMemo(() => (dataset?.districts ?? []).filter((item) => item.stateId === form.stateId).sort((a, b) => a.name.localeCompare(b.name)), [dataset, form.stateId]);
  const mandals = useMemo(() => (dataset?.blocks ?? []).filter((item) => item.districtId === form.districtId).sort((a, b) => a.name.localeCompare(b.name)), [dataset, form.districtId]);

  function setField<K extends keyof RegistrationForm>(key: K, value: RegistrationForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setTouched((current) => ({ ...current, [key]: true }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setNotice(null);
  }

  function validateEmailField() {
    const email = form.email.trim();
    const message = email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? 'errorEmail' : undefined;
    setTouched((current) => ({ ...current, email: true }));
    setErrors((current) => ({ ...current, email: message }));
    return !message;
  }

  function setPhone(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, 10);
    setForm((current) => ({ ...current, phoneNumber: digits }));
    setTouched((current) => ({ ...current, phoneNumber: true }));
    setErrors((current) => ({ ...current, phoneNumber: undefined }));
    setNotice(null);
  }

  async function checkDuplicate(field: 'phoneNumber' | 'whatsappNumber' | 'email', value: string) {
    if ((field !== 'email' && !/^\d{10}$/.test(value)) || (field === 'email' && !value.trim())) return;
    const query = new URLSearchParams({ [field]: value.trim() });
    try {
      const response = await apiRequest<{ data: Record<typeof field, boolean> }>(`/farmers/check-duplicate?${query.toString()}`);
      if (response.data[field]) {
        const messages = { phoneNumber: 'duplicatePhone', whatsappNumber: 'duplicateWhatsapp', email: 'duplicateEmail' } as const;
        setErrors((current) => ({ ...current, [field]: messages[field] }));
        setNotice({ type: 'error', messageKey: messages[field] });
      }
    } catch {
      // Final registration still validates duplicates server-side if this advisory precheck is unavailable.
    }
  }

  function fieldError(key: keyof RegistrationForm) {
    const errorKey = errors[key];
    return (touched[key] || Object.keys(errors).length > 0) && errorKey ? t[errorKey] : undefined;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const nextErrors = validate(form);
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) nextErrors.email = 'errorEmail';
    setErrors(nextErrors);
    setTouched(Object.keys(initialForm).reduce((all, key) => ({ ...all, [key]: true }), {}));
    if (Object.keys(nextErrors).length) {
      setNotice({ type: 'error', messageKey: 'reviewFields' });
      document.querySelector('.field-error')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setSubmitting(true); setNotice(null);
    try {
      const response = await apiRequest<{ farmerId: string; message: string; whatsappConfirmation?: { status: 'sent' | 'not_configured' | 'failed' | 'skipped' } }>('/farmers/register', {
        method: 'POST',
        body: JSON.stringify({
          farmerName: form.farmerName.trim(), phoneNumber: form.phoneNumber, whatsappNumber: form.whatsappNumber || undefined,
          email: form.email.trim() || undefined,
          address: { stateId: form.stateId, stateName: dataset?.states.find((item) => item.id === form.stateId)?.name, districtId: form.districtId, districtName: districts.find((item) => item.id === form.districtId)?.name, mandalId: form.mandalId, mandalName: mandals.find((item) => item.id === form.mandalId)?.name, village: form.village.trim() },
          farmingExperience: form.farmStatus === 'existing' ? 'Existing Farm' : 'Planning a New Farm',
          farmDetails: { farmType: form.farmType, shedType: form.farmType === 'Boiler' ? form.farmCategory : undefined, capacity: Number(form.capacity), planningTimeline: form.farmStatus === 'planning' ? form.timeline : undefined },
          confirmationAccepted: form.confirmed,
          preferredLanguage: language,
        }),
      });
      setRegistrationResult({ farmerId: response.farmerId, whatsappStatus: response.whatsappConfirmation?.status ?? 'not_configured' });
      setForm(initialForm); setErrors({}); setTouched({});
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      setNotice({ type: 'error', messageKey: translateBackendError(error instanceof Error ? error.message : '') });
      const detail = (error as { details?: Record<string, string[]> }).details;
      if (detail) {
        const fieldErrors: Errors = {};
        for (const [key, messages] of Object.entries(detail)) {
          const formKey = serverFieldError(key);
          if (formKey && messages[0]) fieldErrors[formKey] = formKey === 'phoneNumber' ? 'errorPhone' : formKey === 'whatsappNumber' ? 'errorWhatsapp' : formKey === 'email' ? 'errorEmail' : formKey === 'farmerName' ? 'errorFarmerName' : formKey === 'stateId' ? 'errorState' : formKey === 'districtId' ? 'errorDistrict' : formKey === 'mandalId' ? 'errorMandal' : formKey === 'village' ? 'errorVillage' : formKey === 'farmStatus' ? 'errorFarmStatus' : formKey === 'farmType' ? 'errorFarmType' : formKey === 'farmCategory' ? 'errorFarmCategory' : formKey === 'capacity' ? 'errorCapacity' : formKey === 'timeline' ? 'errorTimeline' : 'errorConfirmation';
        }
        setErrors((current) => ({ ...current, ...fieldErrors }));
      }
    } finally { setSubmitting(false); }
  }

  return (
    <main className={`registration-page ${language === 'te' ? 'registration-page-te' : ''}`} lang={language === 'te' ? 'te' : 'en'}>
      <header className="registration-topbar">
        <a className="brand" href="/" aria-label="FarmersData home"><span className="brand-mark">F</span><span>Farmers<span className="brand-light">Data</span></span></a>
        <div className="registration-topbar-tools"><div className="registration-language-switch" role="group" aria-label={t.language}><button type="button" className={language === 'en' ? 'selected' : ''} aria-pressed={language === 'en'} onClick={() => changeLanguage('en')}>{t.english}</button><button type="button" className={language === 'te' ? 'selected' : ''} aria-pressed={language === 'te'} onClick={() => changeLanguage('te')}>{t.telugu}</button></div><span className="topbar-note"><span className="secure-dot" /> {t.publicRegistration}</span></div>
      </header>

      <div className="registration-layout">
        <aside className="registration-aside">
          <div className="aside-orbit orbit-one" /><div className="aside-orbit orbit-two" />
          <div className="aside-content">
            <div className="eyebrow"><span /> {t.asideEyebrow}</div>
            <h1>{t.asideTitleLine1}<br />{t.asideTitleLine2}<br /><em>{t.asideTitleAccent}</em></h1>
            <p>{t.asideDescription}</p>
            <div className="aside-divider" />
            <div className="aside-points">
              <div className="aside-point"><span className="point-icon">↗</span><div><strong>{t.pointOneTitle}</strong><small>{t.pointOneDescription}</small></div></div>
              <div className="aside-point"><span className="point-icon">⌖</span><div><strong>{t.pointTwoTitle}</strong><small>{t.pointTwoDescription}</small></div></div>
              <div className="aside-point"><span className="point-icon">✓</span><div><strong>{t.pointThreeTitle}</strong><small>{t.pointThreeDescription}</small></div></div>
            </div>
          </div>
          <div className="aside-footer">{t.asideFooter} <span>✳</span></div>
        </aside>

        <section className="registration-main">
          {registrationResult ? <div className="registration-success" role="status"><span className="success-seal">✓</span><div className="eyebrow form-eyebrow">{t.registrationComplete}</div><h2>{t.successTitle}</h2><p>{t.successDescription}</p><p className={`whatsapp-confirmation whatsapp-confirmation-${registrationResult.whatsappStatus}`}>{registrationResult.whatsappStatus === 'sent' ? '✓' : 'i'} <span>{t[registrationResult.whatsappStatus === 'sent' ? 'whatsappConfirmationSent' : registrationResult.whatsappStatus === 'failed' ? 'whatsappConfirmationFailed' : registrationResult.whatsappStatus === 'skipped' ? 'whatsappConfirmationSkipped' : 'whatsappConfirmationNotConfigured']}</span></p><div className="farmer-id-card"><span>{t.farmerIdLabel}</span><strong>{registrationResult.farmerId}</strong><small>{t.keepId}</small></div><button className="button-submit" type="button" onClick={() => { setRegistrationResult(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>{t.registerAnother} <span>→</span></button></div> : <>
          <div className="form-heading"><div className="eyebrow form-eyebrow">{t.farmerOnboarding} <span>·</span> {t.minutes}</div><h2>{t.farmerRegistration}</h2><p>{t.registrationDescription}</p><p className="required-note"><Required label={t.required} /> {t.requiredFields}</p></div>
          {notice && <div className={`notice notice-${notice.type}`} role="status" aria-live="polite"><span>{notice.type === 'success' ? '✓' : '!'}</span><p>{t[notice.messageKey]}</p><button type="button" aria-label={t.dismissNotification} onClick={() => setNotice(null)}>×</button></div>}

          <form className="registration-form" onSubmit={(event) => void submit(event)} noValidate>
            <section className="form-section" aria-labelledby="personal-heading">
              <div className="section-heading"><div><h3 id="personal-heading">{t.personalDetails}</h3><p>{t.personalDetailsDescription}</p></div></div>
              <div className="form-grid">
                <div className="form-field full-field"><label htmlFor="farmerName">{t.farmerName} <Required label={t.required} /></label><input id="farmerName" autoComplete="name" placeholder={t.farmerNamePlaceholder} value={form.farmerName} onChange={(e) => setField('farmerName', e.target.value)} aria-invalid={Boolean(fieldError('farmerName'))} />{fieldError('farmerName') && <span className="field-error">{fieldError('farmerName')}</span>}</div>
                <div className="form-field"><label htmlFor="phoneNumber">{t.phoneNumber} <Required label={t.required} /></label><div className="phone-control"><span className="country-code">🇮🇳 +91</span><input id="phoneNumber" inputMode="numeric" autoComplete="tel-national" maxLength={10} placeholder={t.phonePlaceholder} value={form.phoneNumber} onChange={(e) => setPhone(e.target.value)} onBlur={() => void checkDuplicate('phoneNumber', form.phoneNumber)} aria-invalid={Boolean(fieldError('phoneNumber'))} /></div>{fieldError('phoneNumber') && <span className="field-error">{fieldError('phoneNumber')}</span>}</div>
                  <div className="form-field"><label htmlFor="whatsappNumber">{t.whatsappNumber} </label><div className="phone-control"><span className="country-code">🇮🇳 +91</span><input id="whatsappNumber" inputMode="numeric" autoComplete="tel-national" maxLength={10} placeholder={t.whatsappPlaceholder} value={form.whatsappNumber} onChange={(e) => setField('whatsappNumber', e.target.value.replace(/\D/g, '').slice(0, 10))} onBlur={() => void checkDuplicate('whatsappNumber', form.whatsappNumber)} aria-invalid={Boolean(fieldError('whatsappNumber'))} /></div>{fieldError('whatsappNumber') && <span className="field-error">{fieldError('whatsappNumber')}</span>}</div>
                <div className="form-field full-field"><label htmlFor="email">{t.emailAddress} </label><input id="email" type="email" autoComplete="email" placeholder={t.emailPlaceholder} value={form.email} onChange={(e) => setField('email', e.target.value)} onBlur={() => { validateEmailField(); void checkDuplicate('email', form.email); }} aria-invalid={Boolean(fieldError('email'))} />{fieldError('email') && <span className="field-error">{fieldError('email')}</span>}</div>
              </div>
            </section>

            <section className="form-section">
              <div className="form-grid">
                <div className="form-field"><label htmlFor="state">{t.state} <Required label={t.required} /></label><select id="state" value={form.stateId} disabled={locationsLoading || locationsError} onChange={(e) => { const value = e.target.value; setForm((current) => ({ ...current, stateId: value, districtId: '', mandalId: '' })); setTouched((current) => ({ ...current, stateId: true })); setErrors((current) => ({ ...current, stateId: undefined, districtId: undefined, mandalId: undefined })); }} aria-invalid={Boolean(fieldError('stateId'))}><option value="">{locationsLoading ? t.loadingStates : locationsError ? t.locationUnavailable : t.selectState}</option>{(dataset?.states ?? []).slice().sort((a, b) => a.name.localeCompare(b.name)).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>{locationsLoading && <span className="field-hint"><span className="spinner" /> {t.loadingLocationDirectory}</span>}{locationsError && <span className="field-error">{t.locationLoadError}</span>}{fieldError('stateId') && <span className="field-error">{fieldError('stateId')}</span>}</div>
                <div className="form-field"><label htmlFor="district">{t.district} <Required label={t.required} /></label><select id="district" value={form.districtId} disabled={!form.stateId || locationsLoading} onChange={(e) => { const value = e.target.value; setForm((current) => ({ ...current, districtId: value, mandalId: '' })); setTouched((current) => ({ ...current, districtId: true })); setErrors((current) => ({ ...current, districtId: undefined, mandalId: undefined })); }} aria-invalid={Boolean(fieldError('districtId'))}><option value="">{form.stateId ? t.selectDistrict : t.selectStateFirst}</option>{districts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>{fieldError('districtId') && <span className="field-error">{fieldError('districtId')}</span>}</div>
                <div className="form-field full-field"><label htmlFor="mandal">{t.mandal} <Required label={t.required} /></label><select id="mandal" value={form.mandalId} disabled={!form.districtId || locationsLoading || mandals.length === 0} onChange={(e) => setField('mandalId', e.target.value)} aria-invalid={Boolean(fieldError('mandalId'))}><option value="">{form.districtId ? (mandals.length ? t.selectMandal : t.noMandals) : t.selectDistrictFirst}</option>{mandals.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><span className="field-hint">{t.mandalDirectoryHint}</span>{fieldError('mandalId') && <span className="field-error">{fieldError('mandalId')}</span>}</div>
                <div className="form-field full-field"><label htmlFor="village">{t.village} <Required label={t.required} /></label><input id="village" autoComplete="address-level3" placeholder={t.villagePlaceholder} value={form.village} onChange={(e) => setField('village', e.target.value)} aria-invalid={Boolean(fieldError('village'))} />{fieldError('village') && <span className="field-error">{fieldError('village')}</span>}</div>
              </div>
            </section>

            <section className="form-section">
              <fieldset className="choice-fieldset"><legend>{t.farmExperienceQuestion} <Required label={t.required} /></legend><div className="choice-cards"><label className={`choice-card ${form.farmStatus === 'existing' ? 'selected' : ''}`}><input type="radio" name="farmStatus" value="existing" checked={form.farmStatus === 'existing'} onChange={() => { setForm((current) => ({ ...current, farmStatus: 'existing', timeline: '' })); setTouched((current) => ({ ...current, farmStatus: true })); setErrors((current) => ({ ...current, farmStatus: undefined, timeline: undefined })); }} /><span className="choice-symbol">⌂</span><span><strong>{t.existingFarm}</strong><small>{t.existingFarmDescription}</small></span><span className="choice-check">✓</span></label><label className={`choice-card ${form.farmStatus === 'planning' ? 'selected' : ''}`}><input type="radio" name="farmStatus" value="planning" checked={form.farmStatus === 'planning'} onChange={() => { setForm((current) => ({ ...current, farmStatus: 'planning' })); setTouched((current) => ({ ...current, farmStatus: true })); setErrors((current) => ({ ...current, farmStatus: undefined })); }} /><span className="choice-symbol">✳</span><span><strong>{t.planningFarm}</strong><small>{t.planningFarmDescription}</small></span><span className="choice-check">✓</span></label></div>{fieldError('farmStatus') && <span className="field-error">{fieldError('farmStatus')}</span>}</fieldset>
              {form.farmStatus && <div className="conditional-fields">
                <div className="form-grid"><div className="form-field"><label htmlFor="farmType">{form.farmStatus === 'existing' ? t.farmType : t.planningFarmType} <Required label={t.required} /></label><select id="farmType" value={form.farmType} onChange={(e) => { const value = e.target.value as FarmType | ''; setForm((current) => ({ ...current, farmType: value, farmCategory: value === 'Boiler' ? current.farmCategory : '', capacity: current.capacity })); setTouched((current) => ({ ...current, farmType: true })); setErrors((current) => ({ ...current, farmType: undefined, farmCategory: undefined })); }} aria-invalid={Boolean(fieldError('farmType'))}><option value="">{t.selectFarmType}</option><option value="Boiler">{t.boiler}</option><option value="Layer">{t.layer}</option><option value="Integration">{t.integration}</option></select>{fieldError('farmType') && <span className="field-error">{fieldError('farmType')}</span>}</div>
                  {form.farmType === 'Boiler' && <div className="form-field"><label htmlFor="farmCategory">{t.farmCategory} <Required label={t.required} /></label><select id="farmCategory" value={form.farmCategory} onChange={(e) => setField('farmCategory', e.target.value as RegistrationForm['farmCategory'])} aria-invalid={Boolean(fieldError('farmCategory'))}><option value="">{t.selectShedType}</option><option value="Open Shed">{t.openShed}</option><option value="EC Shed">{t.ecShed}</option></select>{fieldError('farmCategory') && <span className="field-error">{fieldError('farmCategory')}</span>}</div>}
                  <div className="form-field full-field"><label htmlFor="capacity">{form.farmStatus === 'existing' ? t.farmCapacity : t.expectedFarmCapacity} <Required label={t.required} /></label><div className="capacity-control"><input id="capacity" inputMode="numeric" placeholder={t.capacityPlaceholder} value={form.capacity} onChange={(e) => setField('capacity', e.target.value.replace(/\D/g, ''))} aria-invalid={Boolean(fieldError('capacity'))} /><span>{t.birds}</span></div>{fieldError('capacity') && <span className="field-error">{fieldError('capacity')}</span>}</div>
                  {form.farmStatus === 'planning' && <div className="form-field full-field"><label htmlFor="timeline">{t.planningTimelineQuestion} <Required label={t.required} /></label><select id="timeline" value={form.timeline} onChange={(e) => setField('timeline', e.target.value)} aria-invalid={Boolean(fieldError('timeline'))}><option value="">{t.selectTimeframe}</option>{timelines.map((item, index) => <option key={item} value={item}>{t[['within1Month', 'within2Months', 'within3Months', 'within6Months', 'within12Months', 'after12Months'][index] as RegistrationTranslationKey]}</option>)}</select>{fieldError('timeline') && <span className="field-error">{fieldError('timeline')}</span>}</div>}</div>
              </div>}
            </section>

            <section className="form-section confirmation-section" aria-labelledby="confirmation-heading">
              <div className="section-heading"><div><h3 id="confirmation-heading">{t.confirmation}</h3><p>{t.confirmationDescription}</p></div></div>
              <label className="confirmation-check"><input type="checkbox" checked={form.confirmed} onChange={(e) => setField('confirmed', e.target.checked)} /><span className="custom-checkbox">✓</span><span>{t.confirmationText} <Required label={t.required} /></span></label>{fieldError('confirmed') && <span className="field-error confirmation-error">{fieldError('confirmed')}</span>}
            </section>
            <div className="form-submit"><p>{t.communityMessage}</p><button className="button-submit" type="submit" disabled={submitting}>{submitting ? <><span className="spinner" /> {t.submittingRegistration}</> : <>{t.submitRegistration} <span>→</span></>}</button><span className="submit-lock">⌑ &nbsp;{t.secureHandling}</span></div>
          </form>
          <footer className="registration-footer"><span>© {new Date().getFullYear()} FarmersData</span><span>{t.footerMessage} <b>✳</b></span></footer>
          </>}
        </section>
      </div>
    </main>
  );
}
