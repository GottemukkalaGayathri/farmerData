import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiRequest } from '../api/client';
import { AdminShell } from '../components/AdminShell';
import { AuthGate } from '../components/AuthGate';

type FarmType = 'Boiler' | 'Layer' | 'Integration';
type Farmer = {
  farmerId: string; name: string; phoneNumber: string; whatsappNumber: string; email?: string;
  region: string; stateId: string; district: string; districtId: string; mandal: string; mandalId: string; village: string; farmingExperience: string;
  farmType: FarmType; shedType?: 'Open Shed' | 'EC Shed'; capacity: number; planningTimeline?: string; addedBy: string; createdAt: string;
  whatsappNotification?: { status: 'pending' | 'sent' | 'failed' | 'not_configured' | 'skipped'; attempts: number };
};
type Locations = {
  states: Array<{ id: string; name: string }>;
  districts: Array<{ id: string; name: string; stateId: string }>;
  blocks: Array<{ id: string; name: string; districtId: string }>;
};
type FarmerForm = {
  farmerName: string; phoneNumber: string; whatsappNumber: string; email: string;
  stateId: string; districtId: string; mandalId: string; village: string;
  experience: '' | 'Existing Farm' | 'Planning a New Farm'; farmType: FarmType | '';
  shedType: '' | 'Open Shed' | 'EC Shed'; capacity: string; timeline: string; confirmed: boolean;
};
const blankForm: FarmerForm = {
  farmerName: '', phoneNumber: '', whatsappNumber: '', email: '', stateId: '', districtId: '', mandalId: '', village: '',
  experience: '', farmType: '', shedType: '', capacity: '', timeline: '', confirmed: false,
};
const timelines = ['Within 1 Month', 'Within 2 Months', 'Within 3 Months', 'Within 6 Months', 'Within 12 Months', 'After 12 Months'];
type FarmerFilters = { name: string; number: string; district: string; mandal: string; village: string; experience: string; farmType: string; minCapacity: string; maxCapacity: string; timeline: string };
const emptyFilters: FarmerFilters = { name: '', number: '', district: '', mandal: '', village: '', experience: '', farmType: '', minCapacity: '', maxCapacity: '', timeline: '' };

function csvValue(value: unknown): string {
  const raw = value == null ? '' : String(value);
  const text = /^[\s]*[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${text.replace(/"/g, '""')}"`;
}

function downloadFarmerCsv(farmers: Farmer[], scope: 'filtered' | 'all') {
  const columns: Array<[string, (farmer: Farmer) => unknown]> = [
    ['Registration ID', (farmer) => farmer.farmerId], ['Name', (farmer) => farmer.name], ['Phone', (farmer) => farmer.phoneNumber],
    ['WhatsApp', (farmer) => farmer.whatsappNumber], ['Email', (farmer) => farmer.email], ['Village', (farmer) => farmer.village],
    ['Mandal', (farmer) => farmer.mandal], ['District', (farmer) => farmer.district], ['State', (farmer) => farmer.region],
    ['Farm status', (farmer) => farmer.farmingExperience], ['Farm type', (farmer) => farmer.farmType],
    ['Capacity', (farmer) => farmer.capacity], ['Planning timeframe', (farmer) => farmer.planningTimeline],
    ['Added by', (farmer) => farmer.addedBy], ['Registration date', (farmer) => farmer.createdAt],
    ['WhatsApp status', (farmer) => farmer.whatsappNotification?.status ?? 'not_configured'],
  ];
  const csv = [columns.map(([title]) => csvValue(title)).join(','), ...farmers.map((farmer) => columns.map(([, value]) => csvValue(value(farmer))).join(','))].join('\r\n');
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `farmers-${scope}-${new Date().toISOString().slice(0, 10)}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function AdminFarmersPage() {
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [locations, setLocations] = useState<Locations | null>(null);
  const [loading, setLoading] = useState(true);
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filters, setFilters] = useState<FarmerFilters>(emptyFilters);
  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState<FarmerForm>(blankForm);
  const [retryingFarmer, setRetryingFarmer] = useState('');
  const [selectedFarmerIds, setSelectedFarmerIds] = useState<Set<string>>(() => new Set());
  const [editingFarmerId, setEditingFarmerId] = useState('');
  const [deleting, setDeleting] = useState(false);

  const loadFarmers = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const response = await apiRequest<{ data: Farmer[] }>('/farmers');
      setFarmers(response.data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Farmer records could not be loaded.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadFarmers(); }, [loadFarmers]);
  useEffect(() => {
    let active = true;
    fetch('/indiaLocations.json').then((response) => {
      if (!response.ok) throw new Error('Location directory could not be loaded.');
      return response.json() as Promise<Locations>;
    }).then((data) => { if (active) setLocations(data); })
      .catch((cause: unknown) => { if (active) setFormError(cause instanceof Error ? cause.message : 'Location directory could not be loaded.'); })
      .finally(() => { if (active) setLocationsLoading(false); });
    return () => { active = false; };
  }, []);

  const districts = useMemo(() => (locations?.districts ?? []).filter((item) => item.stateId === form.stateId).sort((a, b) => a.name.localeCompare(b.name)), [locations, form.stateId]);
  const mandals = useMemo(() => (locations?.blocks ?? []).filter((item) => item.districtId === form.districtId).sort((a, b) => a.name.localeCompare(b.name)), [locations, form.districtId]);
  const visibleFarmers = useMemo(() => {
    const includes = (value: string | undefined, query: string) => !query.trim() || (value ?? '').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
    const minCapacity = filters.minCapacity === '' ? undefined : Number(filters.minCapacity);
    const maxCapacity = filters.maxCapacity === '' ? undefined : Number(filters.maxCapacity);
    return farmers.filter((farmer) => includes(farmer.name, filters.name) &&
      (!filters.number.trim() || [farmer.phoneNumber, farmer.whatsappNumber].some((value) => includes(value, filters.number))) &&
      includes(farmer.district, filters.district) && includes(farmer.mandal, filters.mandal) && includes(farmer.village, filters.village) &&
      (!filters.experience || farmer.farmingExperience === filters.experience) && (!filters.farmType || farmer.farmType === filters.farmType) &&
      (minCapacity === undefined || farmer.capacity >= minCapacity) && (maxCapacity === undefined || farmer.capacity <= maxCapacity) &&
      (!filters.timeline || farmer.planningTimeline === filters.timeline));
  }, [farmers, filters]);
  const activeFilterCount = Object.values(filters).filter(Boolean).length;
  const allVisibleSelected = visibleFarmers.length > 0 && visibleFarmers.every((farmer) => selectedFarmerIds.has(farmer.farmerId));

  async function retryNotification(farmerId: string) {
    setRetryingFarmer(farmerId);
    try {
      const response = await apiRequest<{ status: string }>(`/farmers/${encodeURIComponent(farmerId)}/notification/retry`, { method: 'POST' });
      setNotice(`WhatsApp notification ${response.status}.`);
      await loadFarmers();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Notification retry failed.');
    } finally { setRetryingFarmer(''); }
  }

  function update<K extends keyof FarmerForm>(key: K, value: FarmerForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function openCreate() {
    setEditingFarmerId(''); setForm(blankForm); setFormError(''); setModalOpen(true);
  }

  function openEdit(farmer: Farmer) {
    setEditingFarmerId(farmer.farmerId);
    setForm({
      farmerName: farmer.name, phoneNumber: farmer.phoneNumber, whatsappNumber: farmer.whatsappNumber ?? '', email: farmer.email ?? '',
      stateId: farmer.stateId, districtId: farmer.districtId, mandalId: farmer.mandalId, village: farmer.village,
      experience: farmer.farmingExperience as FarmerForm['experience'], farmType: farmer.farmType,
      shedType: farmer.shedType ?? '', capacity: String(farmer.capacity), timeline: farmer.planningTimeline ?? '', confirmed: true,
    });
    setFormError(''); setModalOpen(true);
  }

  function toggleFarmerSelection(farmerId: string, selected: boolean) {
    setSelectedFarmerIds((current) => {
      const next = new Set(current);
      if (selected) next.add(farmerId); else next.delete(farmerId);
      return next;
    });
  }

  function toggleVisibleSelection(selected: boolean) {
    setSelectedFarmerIds((current) => {
      const next = new Set(current);
      visibleFarmers.forEach((farmer) => selected ? next.add(farmer.farmerId) : next.delete(farmer.farmerId));
      return next;
    });
  }

  async function deleteFarmer(farmer: Farmer) {
    if (!window.confirm(`Delete farmer ${farmer.name} (${farmer.farmerId})? This cannot be undone.`)) return;
    setDeleting(true); setError('');
    try {
      await apiRequest<void>(`/farmers/admin/${encodeURIComponent(farmer.farmerId)}`, { method: 'DELETE' });
      setSelectedFarmerIds((current) => { const next = new Set(current); next.delete(farmer.farmerId); return next; });
      setNotice(`${farmer.name} was deleted.`);
      await loadFarmers();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Farmer could not be deleted.'); }
    finally { setDeleting(false); }
  }

  async function deleteSelectedFarmers() {
    const ids = [...selectedFarmerIds];
    if (!ids.length || !window.confirm(`Delete ${ids.length} selected farmer record(s)? This cannot be undone.`)) return;
    setDeleting(true); setError('');
    try {
      let deletedCount = 0;
      for (let index = 0; index < ids.length; index += 500) {
        const response = await apiRequest<{ deletedCount: number }>('/farmers/admin/bulk', {
          method: 'DELETE', body: JSON.stringify({ farmerIds: ids.slice(index, index + 500) }),
        });
        deletedCount += response.deletedCount;
      }
      setSelectedFarmerIds(new Set()); setNotice(`${deletedCount} farmer record(s) deleted.`);
      await loadFarmers();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Selected farmers could not be deleted.'); }
    finally { setDeleting(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setFormError('');
    if (!/^\d{10}$/.test(form.phoneNumber)) { setFormError('Phone number must contain exactly 10 digits.'); return; }
    if (form.whatsappNumber && !/^\d{10}$/.test(form.whatsappNumber)) { setFormError('WhatsApp number must contain exactly 10 digits.'); return; }
    if (!form.experience || !form.farmType) { setFormError('Choose the farming experience and farm type.'); return; }
    if (!Number.isSafeInteger(Number(form.capacity)) || Number(form.capacity) <= 0) { setFormError('Capacity must be a positive whole number.'); return; }
    if (form.farmType === 'Boiler' && !form.shedType) { setFormError('Choose a shed type for Boiler farms.'); return; }
    if (form.experience === 'Planning a New Farm' && !form.timeline) { setFormError('Choose the planned farm establishment timeframe.'); return; }
    if (!form.confirmed) { setFormError('Confirm that the farmer details are accurate.'); return; }
    setSaving(true);
    try {
      const response = await apiRequest<{ farmerId: string; message: string }>(editingFarmerId ? `/farmers/admin/${encodeURIComponent(editingFarmerId)}` : '/farmers/admin', {
        method: editingFarmerId ? 'PATCH' : 'POST',
        body: JSON.stringify({
          farmerName: form.farmerName.trim(), phoneNumber: form.phoneNumber, whatsappNumber: form.whatsappNumber || undefined,
          email: form.email.trim() || undefined,
          address: {
            stateId: form.stateId, stateName: locations?.states.find((item) => item.id === form.stateId)?.name,
            districtId: form.districtId, districtName: districts.find((item) => item.id === form.districtId)?.name,
            mandalId: form.mandalId, mandalName: mandals.find((item) => item.id === form.mandalId)?.name,
            village: form.village.trim(),
          },
          farmingExperience: form.experience,
          farmDetails: {
            farmType: form.farmType,
            shedType: form.farmType === 'Boiler' ? form.shedType : undefined,
            capacity: Number(form.capacity),
            planningTimeline: form.experience === 'Planning a New Farm' ? form.timeline : undefined,
          },
          confirmationAccepted: true,
        }),
      });
      setModalOpen(false); setForm(blankForm); setEditingFarmerId(''); setNotice(`${response.message} Registration ID: ${response.farmerId}`);
      await loadFarmers();
    } catch (cause) {
      const detail = (cause as { details?: Record<string, string[]> }).details;
      setFormError(detail ? Object.values(detail).flat().join(' ') : cause instanceof Error ? cause.message : 'Farmer record could not be created.');
    } finally { setSaving(false); }
  }

  return <AuthGate adminOnly>{(user) => <AdminShell user={user} current="farmers">
    <div className="admin-page-heading farmers-page-heading"><div><span className="page-eyebrow">FARMER DIRECTORY</span><h1>Farmers</h1><p>Browse, update, export, and manage farmer records.</p></div><button className="admin-primary-link" type="button" onClick={openCreate}><span>＋</span> Add farmer</button></div>
    {error && <div className="admin-alert farmers-alert" role="alert"><span>{error}</span><button type="button" onClick={() => void loadFarmers()}>Retry</button></div>}
    {notice && <div className="users-notice" role="status"><span>✓</span>{notice}<button type="button" aria-label="Dismiss notification" onClick={() => setNotice('')}>×</button></div>}
    <section className="admin-info-panel farmers-panel">
      <div className="users-toolbar farmers-toolbar"><div><span className="page-eyebrow">NETWORK RECORDS</span><h2>Registered farmers <span>{farmers.length}</span></h2></div><div className="farmer-directory-actions"><span className="farmers-result-count">{visibleFarmers.length} results</span><button type="button" className="admin-secondary-link" onClick={() => downloadFarmerCsv(visibleFarmers, 'filtered')}>Download filtered</button><button type="button" className="admin-secondary-link" onClick={() => downloadFarmerCsv(farmers, 'all')}>Download all</button><button type="button" className="farmer-danger-button" disabled={!selectedFarmerIds.size || deleting} onClick={() => void deleteSelectedFarmers()}>Delete selected ({selectedFarmerIds.size})</button></div></div>
      <section className="farmers-filter-panel" aria-label="Filter farmers">
        <header className="farmers-filter-header"><span className="farmers-filter-icon" aria-hidden="true">⌕</span><div className="farmers-filter-intro"><div className="farmers-filter-title-row"><strong>Filter farmers</strong>{activeFilterCount > 0 && <span className="farmers-filter-count">{activeFilterCount} active</span>}</div><p>Find farmers by their details, location, and poultry profile.</p></div><button className="farmers-clear-filters" type="button" onClick={() => setFilters(emptyFilters)} disabled={!activeFilterCount}>Clear all</button></header>
        <div className="farmers-filter-group"><h3>Farmer and location</h3><div className="farmers-filter-grid farmers-filter-grid-search">
          <label>Name<input type="search" value={filters.name} onChange={(event) => setFilters((current) => ({ ...current, name: event.target.value }))} placeholder="Search farmer name" /></label>
          <label>Phone / WhatsApp number<input type="search" inputMode="numeric" value={filters.number} onChange={(event) => setFilters((current) => ({ ...current, number: event.target.value }))} placeholder="Search number" /></label>
          <label>District<input type="search" value={filters.district} onChange={(event) => setFilters((current) => ({ ...current, district: event.target.value }))} placeholder="Search district" /></label>
          <label>Mandal<input type="search" value={filters.mandal} onChange={(event) => setFilters((current) => ({ ...current, mandal: event.target.value }))} placeholder="Search mandal" /></label>
          <label>Village<input type="search" value={filters.village} onChange={(event) => setFilters((current) => ({ ...current, village: event.target.value }))} placeholder="Search village" /></label>
        </div></div>
        <div className="farmers-filter-group"><h3>Poultry profile</h3><div className="farmers-filter-grid farmers-filter-grid-profile">
          <label>Farm status<select value={filters.experience} onChange={(event) => setFilters((current) => ({ ...current, experience: event.target.value }))}><option value="">All statuses</option><option value="Existing Farm">Existing farm</option><option value="Planning a New Farm">Planning a new farm</option></select></label>
          <label>Farm type<select value={filters.farmType} onChange={(event) => setFilters((current) => ({ ...current, farmType: event.target.value }))}><option value="">All types</option><option value="Boiler">Boiler</option><option value="Layer">Layer</option><option value="Integration">Integration</option></select></label>
          <label>Planning timeframe<select value={filters.timeline} onChange={(event) => setFilters((current) => ({ ...current, timeline: event.target.value }))}><option value="">All timeframes</option>{timelines.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
          <fieldset className="farmers-capacity-filter"><legend>Capacity (birds)</legend><div><input type="number" min="1" step="1" aria-label="Minimum capacity in birds" value={filters.minCapacity} onChange={(event) => setFilters((current) => ({ ...current, minCapacity: event.target.value }))} placeholder="Min" /><span>to</span><input type="number" min="1" step="1" aria-label="Maximum capacity in birds" value={filters.maxCapacity} onChange={(event) => setFilters((current) => ({ ...current, maxCapacity: event.target.value }))} placeholder="Max" /></div></fieldset>
        </div></div>
      </section>
      <div className="farmers-table-wrap"><table className="users-table farmers-table"><thead><tr><th><input aria-label="Select all visible farmers" type="checkbox" checked={allVisibleSelected} onChange={(event) => toggleVisibleSelection(event.target.checked)} /></th><th>REGISTRATION</th><th>FARMER</th><th>CONTACT</th><th>LOCATION</th><th>FARM</th><th>BIRDS</th><th>ADDED BY</th><th>REGISTERED</th><th>WHATSAPP</th><th>ACTIONS</th></tr></thead><tbody>
        {loading ? <tr><td colSpan={11}><div className="users-loading"><span className="spinner"/> Loading farmer records…</div></td></tr> : visibleFarmers.length === 0 ? <tr><td colSpan={11}><div className="users-empty"><span>♧</span><strong>{activeFilterCount ? 'No matching farmers' : 'No farmer records yet'}</strong><small>{activeFilterCount ? 'Adjust or clear filters to see more results.' : 'Farmer registrations will appear here.'}</small></div></td></tr> : visibleFarmers.map((farmer) => <tr key={farmer.farmerId}>
          <td data-label="Select"><input aria-label={`Select ${farmer.name}`} type="checkbox" checked={selectedFarmerIds.has(farmer.farmerId)} onChange={(event) => toggleFarmerSelection(farmer.farmerId, event.target.checked)} /></td>
          <td data-label="Registration" className="farmer-id-cell">{farmer.farmerId}</td><td data-label="Farmer"><strong className="farmer-name-cell">{farmer.name}</strong>{farmer.email && <small className="farmer-email-cell">{farmer.email}</small>}</td>
          <td data-label="Contact">{farmer.phoneNumber}<small className="farmer-email-cell">WhatsApp {farmer.whatsappNumber}</small></td>
          <td data-label="Location">{[farmer.village, farmer.mandal, farmer.district, farmer.region].filter(Boolean).join(', ')}</td>
          <td data-label="Farm">{farmer.farmType}<small className="farmer-email-cell">{farmer.farmingExperience}</small></td><td data-label="Birds">{farmer.capacity.toLocaleString()}</td><td data-label="Added by">{farmer.addedBy}</td>
          <td data-label="Registered">{new Date(farmer.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</td>
          <td data-label="WhatsApp">{farmer.whatsappNotification?.status ?? 'not_configured'}<small className="farmer-email-cell">{farmer.whatsappNotification?.attempts ?? 0} attempt(s)</small>{farmer.whatsappNotification?.status === 'failed' && <button type="button" className="cancel-modal-button" disabled={retryingFarmer === farmer.farmerId} onClick={() => void retryNotification(farmer.farmerId)}>{retryingFarmer === farmer.farmerId ? 'Retrying…' : 'Retry'}</button>}</td>
          <td data-label="Actions"><div className="farmer-row-actions"><button type="button" className="farmer-edit-button" onClick={() => openEdit(farmer)}>Edit</button><button type="button" className="farmer-delete-button" disabled={deleting} onClick={() => void deleteFarmer(farmer)}>Delete</button></div></td>
        </tr>)}
      </tbody></table></div>
    </section>

    {modalOpen && <div className="user-modal-backdrop farmer-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setModalOpen(false); }}><section className="user-modal farmer-modal" role="dialog" aria-modal="true" aria-labelledby="farmer-modal-title"><header className="farmer-modal-header"><div className="farmer-modal-icon" aria-hidden="true">♧</div><div className="farmer-modal-title"><span className="page-eyebrow">FARMER DIRECTORY</span><h2 id="farmer-modal-title">{editingFarmerId ? 'Edit farmer' : 'Add a farmer'}</h2><p>{editingFarmerId ? 'Update the farmer profile details.' : 'Create a complete farmer profile for the network.'}</p></div><button type="button" className="modal-close" onClick={() => setModalOpen(false)} aria-label="Close dialog" disabled={saving}>×</button></header>
      {formError && <div className="login-error" role="alert"><span>!</span>{formError}</div>}
      <form className="farmer-create-form" onSubmit={(event) => void submit(event)}>
        <section className="farmer-form-section"><div className="farmer-form-grid">
          <label>Farmer name <b>*</b><input autoComplete="name" maxLength={120} required value={form.farmerName} onChange={(event) => update('farmerName', event.target.value)} /></label>
          <label>Phone number <b>*</b><input type="tel" inputMode="numeric" maxLength={10} required value={form.phoneNumber} onChange={(event) => update('phoneNumber', event.target.value.replace(/\D/g, '').slice(0, 10))} /></label>
          <label>WhatsApp number <span>(optional)</span><input type="tel" inputMode="numeric" maxLength={10} value={form.whatsappNumber} onChange={(event) => update('whatsappNumber', event.target.value.replace(/\D/g, '').slice(0, 10))} /></label>
          <label>Email <span>(optional)</span><input type="email" value={form.email} onChange={(event) => update('email', event.target.value)} /></label>
        </div></section>
        <section className="farmer-form-section"><div className="farmer-form-grid">
          <label>State <b>*</b><select required value={form.stateId} disabled={locationsLoading} onChange={(event) => setForm((current) => ({ ...current, stateId: event.target.value, districtId: '', mandalId: '' }))}><option value="">{locationsLoading ? 'Loading states…' : 'Select state'}</option>{(locations?.states ?? []).slice().sort((a, b) => a.name.localeCompare(b.name)).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>District <b>*</b><select required value={form.districtId} disabled={!form.stateId} onChange={(event) => setForm((current) => ({ ...current, districtId: event.target.value, mandalId: '' }))}><option value="">Select district</option>{districts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>Mandal / block <b>*</b><select required value={form.mandalId} disabled={!form.districtId || !mandals.length} onChange={(event) => update('mandalId', event.target.value)}><option value="">Select mandal / block</option>{mandals.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>Village <b>*</b><input required maxLength={120} value={form.village} onChange={(event) => update('village', event.target.value)} /></label>
        </div></section>
        <section className="farmer-form-section"><div className="farmer-form-grid">
          <label className="farmer-form-span">Farm status <b>*</b><select required value={form.experience} onChange={(event) => setForm((current) => ({ ...current, experience: event.target.value as FarmerForm['experience'], timeline: event.target.value === 'Existing Farm' ? '' : current.timeline }))}><option value="">Select farm status</option><option>Existing Farm</option><option>Planning a New Farm</option></select></label>
          {form.experience && <>
            <label>{form.experience === 'Existing Farm' ? 'Farm type' : 'Planning farm type'} <b>*</b><select required value={form.farmType} onChange={(event) => setForm((current) => ({ ...current, farmType: event.target.value as FarmerForm['farmType'], shedType: event.target.value === 'Boiler' ? current.shedType : '' }))}><option value="">Select farm type</option><option>Boiler</option><option>Layer</option><option>Integration</option></select></label>
            {form.farmType === 'Boiler' && <label>Shed type <b>*</b><select required value={form.shedType} onChange={(event) => update('shedType', event.target.value as FarmerForm['shedType'])}><option value="">Select shed type</option><option>Open Shed</option><option>EC Shed</option></select></label>}
            <label>Capacity (birds) <b>*</b><input type="number" min="1" step="1" required value={form.capacity} onChange={(event) => update('capacity', event.target.value)} /></label>
            {form.experience === 'Planning a New Farm' && <label>Establishment timeframe <b>*</b><select required value={form.timeline} onChange={(event) => update('timeline', event.target.value)}><option value="">Select timeframe</option>{timelines.map((item) => <option key={item}>{item}</option>)}</select></label>}
          </>}
        </div></section>
        <div className="farmer-confirm-box"><label className="farmer-confirm"><input type="checkbox" checked={form.confirmed} onChange={(event) => update('confirmed', event.target.checked)} /> <span><strong>Confirm farmer information</strong><small>I confirm these details are accurate and complete.</small></span> <b>*</b></label></div>
        <footer className="farmer-modal-actions"><span><b>*</b> Required fields</span><div><button className="cancel-modal-button" type="button" onClick={() => setModalOpen(false)} disabled={saving}>Cancel</button><button className="admin-primary-link" type="submit" disabled={saving}>{saving ? <><span className="spinner"/> Saving farmer…</> : <>{editingFarmerId ? 'Save changes' : 'Create farmer record'} <span>→</span></>}</button></div></footer>
      </form>
    </section></div>}
  </AdminShell>}</AuthGate>;
}
