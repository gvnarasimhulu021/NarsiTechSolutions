import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Eye, Mail, X, RefreshCw, Pencil, Trash2, ArrowRight, UserX, RotateCcw } from 'lucide-react';
import { api, getErrorMessage } from '../api';

function ScoreBadge({ score }) {
  if (score === null || score === undefined) return <span className="text-[#9FB3CE]">N/A</span>;
  const cls = score >= 75 ? 'text-emerald-300' : score >= 50 ? 'text-amber-300' : 'text-rose-300';
  return <span className={`font-semibold ${cls}`}>{score}%</span>;
}

function StatusBadge({ status }) {
  const map = { APPLIED: 'badge-blue', SHORTLISTED: 'badge-green', REJECTED: 'badge-red' };
  return <span className={`badge ${map[status] || 'badge-slate'}`}>{status}</span>;
}

const emptyJob = { title: '', location: '', experienceLevel: '', description: '', requiredSkills: '' };

export default function AdminDashboard({ view = 'dashboard' }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const routeJobId = Number(searchParams.get('jobId'));
  const [jobs, setJobs] = useState([]);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [dashboardStats, setDashboardStats] = useState({ totalApplicants: 0, awaitingReview: 0, shortlisted: 0 });
  const [jobForm, setJobForm] = useState(emptyJob);
  const [editingJobId, setEditingJobId] = useState(null);
  const [showJobForm, setShowJobForm] = useState(false);
  const [savingJob, setSavingJob] = useState(false);
  const [formMsg, setFormMsg] = useState({ type: '', text: '' });

  const [selectedJobId, setSelectedJobId] = useState(null);
  const [applicantsByJob, setApplicantsByJob] = useState({});
  const [loadingApplicants, setLoadingApplicants] = useState({});
  const [applicantError, setApplicantError] = useState({});

  const [shortlistTarget, setShortlistTarget] = useState(null);
  const [shortlistForm, setShortlistForm] = useState({ subject: '', message: '' });
  const [shortlistLoading, setShortlistLoading] = useState(false);
  const [shortlistMsg, setShortlistMsg] = useState({ type: '', text: '' });

  const [toast, setToast] = useState(null);
  const showToast = (type, text) => {
    setToast({ type, text });
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(() => setToast(null), 3200);
  };

  const loadJobs = async (opts = {}) => {
    setLoadingJobs(true);
    setLoadError('');
    try {
      const [jobsRes, statsRes] = await Promise.allSettled([
        api.get('/api/admin/jobs'),
        api.get('/api/admin/dashboard/stats'),
      ]);
      if (jobsRes.status === 'fulfilled') {
        const list = jobsRes.value.data || [];
        setJobs(list);
        setSelectedJobId((prev) => {
          if (opts.keepSelection && prev && list.some(j => j.id === prev)) return prev;
          return prev ?? (list[0]?.id ?? null);
        });
      } else {
        throw jobsRes.reason;
      }
      if (statsRes.status === 'fulfilled') setDashboardStats(statsRes.value.data || {});
    } catch (e) {
      setLoadError(getErrorMessage(e, 'Could not load admin dashboard.'));
    } finally {
      setLoadingJobs(false);
    }
  };

  useEffect(() => { loadJobs(); }, []);

  useEffect(() => {
    if (routeJobId && jobs.some(job => job.id === routeJobId)) {
      setSelectedJobId(routeJobId);
    }
  }, [jobs, routeJobId]);

  const stats = useMemo(() => {
    const total = jobs.length;
    const active = jobs.filter(j => j.active).length;
    return { total, active };
  }, [jobs]);

  const selectedJob = useMemo(() => jobs.find(j => j.id === selectedJobId) || null, [jobs, selectedJobId]);
  const selectedApplicants = applicantsByJob[selectedJobId] || [];

  const loadApplicants = async (jobId) => {
    if (!jobId) return;
    setLoadingApplicants(prev => ({ ...prev, [jobId]: true }));
    setApplicantError(prev => ({ ...prev, [jobId]: '' }));
    try {
      const res = await api.get(`/api/admin/jobs/${jobId}/applicants`);
      setApplicantsByJob(prev => ({ ...prev, [jobId]: res.data || [] }));
    } catch (err) {
      setApplicantError(prev => ({ ...prev, [jobId]: getErrorMessage(err, 'Failed to load applicants.') }));
    } finally {
      setLoadingApplicants(prev => ({ ...prev, [jobId]: false }));
    }
  };

  useEffect(() => { if (selectedJobId && !applicantsByJob[selectedJobId]) loadApplicants(selectedJobId); }, [selectedJobId]); // eslint-disable-line

  const handleFormChange = (e) => setJobForm({ ...jobForm, [e.target.name]: e.target.value });
  const openCreateForm = () => { setEditingJobId(null); setJobForm(emptyJob); setFormMsg({ type: '', text: '' }); setShowJobForm(true); };
  const editJob = (job) => {
    setEditingJobId(job.id);
    setJobForm({ title: job.title || '', location: job.location || '', experienceLevel: job.experienceLevel || '', description: job.description || '', requiredSkills: job.requiredSkills || '' });
    setFormMsg({ type: '', text: '' }); setShowJobForm(true);
  };
  const closeJobForm = () => { setShowJobForm(false); setEditingJobId(null); setJobForm(emptyJob); setFormMsg({ type: '', text: '' }); };

  const saveJob = async (e) => {
    e.preventDefault();
    setSavingJob(true); setFormMsg({ type: '', text: '' });
    try {
      if (editingJobId) {
        await api.put(`/api/admin/jobs/${editingJobId}`, jobForm);
        showToast('success', 'Job updated.');
      } else {
        const res = await api.post('/api/admin/jobs', jobForm);
        showToast('success', 'Job posted.');
        if (res.data?.id) setSelectedJobId(res.data.id);
      }
      await loadJobs({ keepSelection: true });
      closeJobForm();
    } catch (err) {
      setFormMsg({ type: 'error', text: getErrorMessage(err, 'Failed to save job.') });
    } finally { setSavingJob(false); }
  };

  const deleteJob = async (job) => {
    if (!window.confirm(`Delete "${job.title}"? Jobs with applicants cannot be deleted.`)) return;
    try {
      await api.delete(`/api/admin/jobs/${job.id}`);
      showToast('success', 'Job deleted.');
      if (selectedJobId === job.id) setSelectedJobId(null);
      await loadJobs();
    } catch (err) { showToast('error', getErrorMessage(err, 'Could not delete this job.')); }
  };

  const toggleJob = async (jobId) => {
    try { await api.patch(`/api/admin/jobs/${jobId}/toggle`); await loadJobs({ keepSelection: true }); }
    catch (err) { showToast('error', getErrorMessage(err, 'Failed to toggle job status.')); }
  };

  const updateApplicantStatus = async (applicant, job, status) => {
    try {
      await api.patch(`/api/admin/applications/${applicant.id}/status`, { status });
      await Promise.all([loadApplicants(job.id), loadJobs({ keepSelection: true })]);
      showToast('success', `Status updated to ${status}.`);
    } catch (err) { showToast('error', getErrorMessage(err, 'Could not update status.')); }
  };

  const openResume = async (appId) => {
    try {
      const res = await api.get(`/api/admin/applications/${appId}/resume`, { responseType: 'blob' });
      const blob = new Blob([res.data], { type: res.headers['content-type'] || 'application/octet-stream' });
      const url = window.URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => window.URL.revokeObjectURL(url), 60_000);
    } catch (err) { showToast('error', getErrorMessage(err, 'Could not open resume.')); }
  };

  const openShortlist = (applicant, job) => {
    setShortlistTarget({ applicant, job });
    setShortlistMsg({ type: '', text: '' });
    setShortlistForm({
      subject: `Interview Invitation - ${job.title} at NarsiTech Solutions`,
      message: `Dear ${applicant.candidateName},\n\nCongratulations! Your profile has been shortlisted for the ${job.title} role at NarsiTech Solutions. We would like to invite you for the next round of interviews.\n\nPlease reply to confirm your availability.\n\nBest regards,\nHR Team, NarsiTech Solutions`,
    });
  };

  const submitShortlist = async (e) => {
    e.preventDefault();
    if (!shortlistTarget) return;
    setShortlistLoading(true); setShortlistMsg({ type: '', text: '' });
    try {
      const res = await api.post(`/api/admin/applications/${shortlistTarget.applicant.id}/shortlist`, shortlistForm);
      const msg = res.data?.message || 'Candidate shortlisted and invitation email sent.';
      showToast('success', msg);
      await Promise.all([loadApplicants(shortlistTarget.job.id), loadJobs({ keepSelection: true })]);
      setShortlistTarget(null);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to shortlist candidate.');
      setShortlistMsg({ type: 'error', text: msg });
      showToast('error', msg);
    } finally { setShortlistLoading(false); }
  };

  return (
    <main className="pt-24 pb-16 px-6 min-h-screen">
      <div className="max-w-[1280px] mx-auto">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8">
          <div>
            <p className="text-[#9FB3CE] text-sm mb-1">{view === 'jobs' ? 'Job Management' : view === 'applicants' ? 'Candidate Review' : 'Dashboard'}</p>
            <h1 className="text-3xl md:text-4xl font-bold text-[#E6EDF7]">
              {view === 'jobs' ? 'Job Openings' : view === 'applicants' ? 'Applicant Pipeline' : 'Hiring Command Center'}
            </h1>
          </div>
          <div className="flex gap-3">
            <button onClick={() => loadJobs({ keepSelection: true })} className="btn-secondary !py-2.5 text-sm"><RefreshCw size={15} /> Refresh</button>
            {view !== 'applicants' && <button onClick={openCreateForm} className="btn-primary !py-2.5 text-sm"><Plus size={16} /> New Job</button>}
          </div>
        </div>

        {toast && (
          <div className={`mb-4 md:mb-0 md:fixed md:top-20 md:right-6 z-[80] w-full md:max-w-sm px-4 py-3 rounded-xl border shadow-xl text-sm break-words ${toast.type === 'success' ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200' : 'bg-red-500/15 border-red-500/30 text-red-200'}`}>
            {toast.text}
          </div>
        )}

        {loadError && <div className="mb-6 bg-red-500/10 border border-red-500/30 text-red-300 text-sm px-4 py-3 rounded-xl break-words">{loadError}</div>}

        {view === 'dashboard' && <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {[
            { label: 'Total Jobs', value: stats.total },
            { label: 'Active Jobs', value: stats.active },
            { label: 'Total Applicants', value: dashboardStats.totalApplicants || 0 },
            { label: 'Pending Reviews', value: dashboardStats.awaitingReview || 0 },
          ].map((item) => (
            <div key={item.label} className="glass rounded-[20px] p-5">
              <p className="text-[#9FB3CE] text-sm">{item.label}</p>
              <p className="text-3xl font-bold text-[#E6EDF7] mt-2">{loadingJobs ? '—' : item.value}</p>
            </div>
          ))}
        </div>}

        {view === 'dashboard' && (
          <section className="grid md:grid-cols-2 gap-4">
            <Link to="/admin/jobs" className="glass rounded-[20px] p-6 flex items-center justify-between gap-4 hover:border-[#22D3EE]/30 border border-transparent transition-colors">
              <div><h2 className="text-lg font-semibold text-[#E6EDF7]">Manage job openings</h2><p className="text-sm text-[#9FB3CE] mt-1">Create, edit, close, or remove role postings.</p></div>
              <ArrowRight className="text-[#22D3EE] shrink-0" />
            </Link>
            <Link to="/admin/applicants" className="glass rounded-[20px] p-6 flex items-center justify-between gap-4 hover:border-[#22D3EE]/30 border border-transparent transition-colors">
              <div><h2 className="text-lg font-semibold text-[#E6EDF7]">Review applicants</h2><p className="text-sm text-[#9FB3CE] mt-1">Review ATS matches and update candidate status.</p></div>
              <ArrowRight className="text-[#22D3EE] shrink-0" />
            </Link>
          </section>
        )}

        {view === 'jobs' && <section className="glass rounded-[20px] overflow-hidden mb-8">
          <div className="px-5 py-4 border-b border-white/10">
            <h2 className="text-lg font-semibold text-[#E6EDF7]">Job advertisements</h2>
            <p className="text-xs text-[#9FB3CE] mt-1">Manage openings and review applicants.</p>
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm min-w-[860px]">
              <thead>
                <tr className="text-left text-[#9FB3CE] border-b border-white/10">
                  <th className="px-5 py-4 font-medium text-xs tracking-wide">TITLE</th>
                  <th className="px-5 py-4 font-medium text-xs tracking-wide">LOCATION</th>
                  <th className="px-5 py-4 font-medium text-xs tracking-wide">APPLICANTS</th>
                  <th className="px-5 py-4 font-medium text-xs tracking-wide">STATUS</th>
                  <th className="px-5 py-4 font-medium text-xs tracking-wide">ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {loadingJobs ? (
                  <tr><td colSpan="5" className="px-5 py-10 text-center text-[#9FB3CE]">Loading jobs...</td></tr>
                ) : jobs.length === 0 ? (
                  <tr><td colSpan="5" className="px-5 py-10 text-center text-[#9FB3CE]">No jobs posted yet.</td></tr>
                ) : jobs.map((job) => (
                  <tr key={job.id} className={`border-b border-white/5 last:border-0 ${selectedJobId === job.id ? 'bg-[#22D3EE]/[0.04]' : ''}`}>
                    <td className="px-5 py-4">
                      <button onClick={() => { setSelectedJobId(job.id); }} className="text-left font-medium text-[#E6EDF7] hover:text-[#67E8F9]">{job.title}</button>
                      <div className="text-xs text-[#9FB3CE] mt-1">{job.experienceLevel || 'Experience not specified'}</div>
                    </td>
                    <td className="px-5 py-4 text-[#9FB3CE]">{job.location || '-'}</td>
                    <td className="px-5 py-4 text-[#9FB3CE]">{applicantsByJob[job.id]?.length ?? '—'}</td>
                    <td className="px-5 py-4">
                      <span className={`badge ${job.active ? 'badge-green' : 'badge-slate'}`}>{job.active ? 'ACTIVE' : 'CLOSED'}</span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                        <button onClick={() => navigate(`/admin/applicants?jobId=${job.id}`)} className="text-[#22D3EE] hover:underline">View Applicants</button>
                        <button onClick={() => editJob(job)} className="text-[#9FB3CE] hover:text-[#E6EDF7] inline-flex items-center gap-1"><Pencil size={13} /> Edit</button>
                        <button onClick={() => toggleJob(job.id)} className="text-[#9FB3CE] hover:text-[#E6EDF7]">{job.active ? 'Close' : 'Reopen'}</button>
                        <button onClick={() => deleteJob(job)} className="text-rose-300 hover:text-rose-200 inline-flex items-center gap-1"><Trash2 size={13} /> Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="md:hidden divide-y divide-white/5">
            {loadingJobs ? (
              <p className="px-4 py-8 text-center text-sm text-[#9FB3CE]">Loading jobs...</p>
            ) : jobs.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-[#9FB3CE]">No jobs posted yet.</p>
            ) : jobs.map((job) => (
              <div key={job.id} className="p-4 space-y-3">
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-[#E6EDF7] text-[15px] leading-snug break-words">{job.title}</h3>
                    <span className={`badge shrink-0 ${job.active ? 'badge-green' : 'badge-slate'}`}>{job.active ? 'ACTIVE' : 'CLOSED'}</span>
                  </div>
                  <p className="text-xs text-[#9FB3CE] mt-1 break-words">
                    {[job.location || 'Location not specified', job.experienceLevel].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button onClick={() => navigate(`/admin/applicants?jobId=${job.id}`)} className="btn-secondary !py-1.5 !px-3 text-xs">View Applicants</button>
                  <button onClick={() => editJob(job)} className="btn-secondary !py-1.5 !px-3 text-xs inline-flex items-center gap-1"><Pencil size={13} /> Edit</button>
                  <button onClick={() => toggleJob(job.id)} className="btn-secondary !py-1.5 !px-3 text-xs">{job.active ? 'Close' : 'Reopen'}</button>
                  <button onClick={() => deleteJob(job)} className="btn-secondary !py-1.5 !px-3 text-xs text-rose-300 inline-flex items-center gap-1"><Trash2 size={13} /> Delete</button>
                </div>
              </div>
            ))}
          </div>
        </section>}

        {view === 'applicants' && <section className="glass rounded-[20px] overflow-hidden">
          <div className="px-5 py-5 border-b border-white/10">
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
              <div>
                <p className="text-[#9FB3CE] text-sm mb-1">Applicants</p>
                <h2 className="text-2xl font-bold text-[#E6EDF7]">{selectedJob ? selectedJob.title : 'Select a job'}</h2>
                <p className="text-[#9FB3CE] text-sm mt-1">
                  {selectedJob ? `${selectedApplicants.length} applicants ranked by ATS score, highest first` : 'Choose a job to view ranked applicants.'}
                </p>
              </div>
              <div className="w-full md:w-auto">
                <select
                  aria-label="Select job for applicants"
                  value={selectedJobId || ''}
                  onChange={(e) => {
                    const jobId = Number(e.target.value) || null;
                    setSelectedJobId(jobId);
                    setSearchParams(jobId ? { jobId: String(jobId) } : {}, { replace: true });
                  }}
                  className="input-field !py-2.5 text-sm w-full md:w-auto md:min-w-[220px]"
                >
                  <option value="">Select a job</option>
                  {jobs.map(job => <option key={job.id} value={job.id}>{job.title}</option>)}
                </select>
              </div>
            </div>
          </div>

          {!selectedJob ? (
            <div className="px-5 py-12 text-center text-[#9FB3CE]">Select a job from the table above.</div>
          ) : loadingApplicants[selectedJob.id] ? (
            <div className="px-5 py-12 text-center text-[#9FB3CE]">Loading applicants...</div>
          ) : applicantError[selectedJob.id] ? (
            <div className="p-5"><div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-sm">{applicantError[selectedJob.id]}</div></div>
          ) : selectedApplicants.length === 0 ? (
            <div className="px-5 py-12 text-center text-[#9FB3CE]">No applications yet for this role.</div>
          ) : (
            <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm min-w-[1080px]">
                <thead>
                  <tr className="text-left text-[#9FB3CE] border-b border-white/10">
                    <th className="px-5 py-4 font-medium text-xs tracking-wide">RANK</th>
                    <th className="px-5 py-4 font-medium text-xs tracking-wide">CANDIDATE</th>
                    <th className="px-5 py-4 font-medium text-xs tracking-wide">ATS</th>
                    <th className="px-5 py-4 font-medium text-xs tracking-wide">MATCHED</th>
                    <th className="px-5 py-4 font-medium text-xs tracking-wide">MISSING</th>
                    <th className="px-5 py-4 font-medium text-xs tracking-wide">STATUS / ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedApplicants.map((a, idx) => (
                    <tr key={a.id} className="border-b border-white/5 last:border-0 align-top">
                      <td className="px-5 py-4 text-[#E6EDF7] font-semibold">#{idx + 1}</td>
                      <td className="px-5 py-4">
                        <div className="font-medium text-[#E6EDF7]">{a.candidateName}</div>
                        <div className="text-xs text-[#9FB3CE] mt-0.5">{a.email}</div>
                        {a.phone && <div className="text-xs text-[#9FB3CE] mt-0.5">{a.phone}</div>}
                      </td>
                      <td className="px-5 py-4"><ScoreBadge score={a.atsScore} /></td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap gap-1.5 max-w-[220px]">
                          {(a.matchedSkills || []).length === 0 ? <span className="text-xs text-[#9FB3CE]">-</span> : (a.matchedSkills || []).slice(0, 6).map((s, i) => (
                            <span key={i} className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-300 text-[11px] border border-emerald-500/20">{s}</span>
                          ))}
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap gap-1.5 max-w-[220px]">
                          {(a.missingSkills || []).length === 0 ? <span className="text-xs text-[#9FB3CE]">-</span> : (a.missingSkills || []).slice(0, 6).map((s, i) => (
                            <span key={i} className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 text-[11px] border border-amber-500/20">{s}</span>
                          ))}
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex flex-col gap-2 min-w-[220px]">
                          <div className="flex items-center gap-2 flex-wrap">
                            <StatusBadge status={a.status} />
                            <button onClick={() => openResume(a.id)} className="text-[#22D3EE] hover:underline text-sm inline-flex items-center gap-1"><Eye size={14} /> View Resume</button>
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <button onClick={() => openShortlist(a, selectedJob)} className="btn-primary !py-1.5 !px-3 text-xs">
                              <Mail size={13} /> {a.status === 'SHORTLISTED' ? 'Resend Mail' : 'Shortlist & Send Mail'}
                            </button>
                            {a.status !== 'REJECTED' ? (
                              <button onClick={() => updateApplicantStatus(a, selectedJob, 'REJECTED')} className="btn-secondary !py-1.5 !px-3 text-xs text-rose-300">
                                <UserX size={13} /> Reject
                              </button>
                            ) : (
                              <button onClick={() => updateApplicantStatus(a, selectedJob, 'APPLIED')} className="btn-secondary !py-1.5 !px-3 text-xs">
                                <RotateCcw size={13} /> Restore
                              </button>
                            )}
                          </div>
                          <select
                            value={a.status}
                            onChange={(e) => updateApplicantStatus(a, selectedJob, e.target.value)}
                            className="bg-white/5 border border-white/15 text-[#E6EDF7] text-xs rounded-lg px-2.5 py-2 outline-none focus:border-[#22D3EE] max-w-[180px]"
                          >
                            <option value="APPLIED">Applied</option>
                            <option value="SHORTLISTED">Shortlisted</option>
                            <option value="REJECTED">Rejected</option>
                          </select>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="md:hidden divide-y divide-white/5">
              {selectedApplicants.map((a, idx) => {
                const scoreCls = a.atsScore === null || a.atsScore === undefined
                  ? 'badge-slate'
                  : a.atsScore >= 75 ? 'badge-green' : a.atsScore >= 50 ? 'badge-amber' : 'badge-red';
                return (
                  <div key={a.id} className="p-4">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="text-sm font-semibold text-[#22D3EE] shrink-0 pt-0.5">#{idx + 1}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-semibold text-[#E6EDF7] text-[15px] truncate">{a.candidateName}</p>
                          <span className={`badge shrink-0 ${scoreCls}`}>{a.atsScore ?? 'N/A'}% ATS</span>
                        </div>
                        <p className="text-xs text-[#9FB3CE] truncate mt-0.5">{a.email}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <StatusBadge status={a.status} />
                      <button onClick={() => openResume(a.id)} className="btn-secondary !py-1.5 !px-3 text-xs inline-flex items-center gap-1"><Eye size={13} /> Resume</button>
                      <button onClick={() => openShortlist(a, selectedJob)} className="btn-primary !py-1.5 !px-3 text-xs inline-flex items-center gap-1">
                        <Mail size={13} /> {a.status === 'SHORTLISTED' ? 'Resend Mail' : 'Shortlist'}
                      </button>
                      <select
                        value={a.status}
                        onChange={(e) => updateApplicantStatus(a, selectedJob, e.target.value)}
                        aria-label={`Status for ${a.candidateName}`}
                        className="bg-white/5 border border-white/15 text-[#E6EDF7] text-xs rounded-lg px-2 py-1.5 outline-none focus:border-[#22D3EE] flex-1 min-w-[110px] max-w-[150px]"
                      >
                        <option value="APPLIED">Applied</option>
                        <option value="SHORTLISTED">Shortlisted</option>
                        <option value="REJECTED">Rejected</option>
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
            </>
          )}
        </section>}
      </div>

      {showJobForm && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="glass-strong rounded-[20px] w-full max-w-2xl p-6 md:p-7 relative shadow-2xl max-h-[90vh] overflow-y-auto">
            <button onClick={closeJobForm} className="absolute top-4 right-4 p-2 text-[#9FB3CE] hover:text-white hover:bg-white/5 rounded-lg"><X size={18} /></button>
            <p className="text-[#22D3EE] text-xs font-semibold uppercase tracking-wider mb-1">{editingJobId ? 'Edit job' : 'New job'}</p>
            <h2 className="text-2xl font-bold text-[#E6EDF7] mb-6 pr-8">{editingJobId ? 'Edit job posting' : 'Post a new role'}</h2>
            <form onSubmit={saveJob} className="space-y-4">
              {formMsg.text && <div className={`text-sm px-4 py-3 rounded-xl border ${formMsg.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-red-500/10 border-red-500/30 text-red-300'}`}>{formMsg.text}</div>}
              <div>
                <label className="label" htmlFor="title">Job title *</label>
                <input id="title" name="title" required value={jobForm.title} onChange={handleFormChange} className="input-field" placeholder="e.g. Java Backend Developer" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div><label className="label" htmlFor="location">Location</label><input id="location" name="location" value={jobForm.location} onChange={handleFormChange} className="input-field" placeholder="Bengaluru" /></div>
                <div><label className="label" htmlFor="experienceLevel">Experience</label><input id="experienceLevel" name="experienceLevel" value={jobForm.experienceLevel} onChange={handleFormChange} className="input-field" placeholder="3-5 yrs" /></div>
              </div>
              <div>
                <label className="label" htmlFor="requiredSkills">Required skills (comma-separated)</label>
                <input id="requiredSkills" name="requiredSkills" value={jobForm.requiredSkills} onChange={handleFormChange} className="input-field" placeholder="Java, Spring Boot, PostgreSQL" />
              </div>
              <div>
                <label className="label" htmlFor="description">Job description *</label>
                <textarea id="description" name="description" required value={jobForm.description} onChange={handleFormChange} rows={7} className="input-field resize-y" placeholder="Describe responsibilities and requirements..." />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={closeJobForm} className="btn-secondary flex-1 justify-center" disabled={savingJob}>Cancel</button>
                <button type="submit" disabled={savingJob} className="btn-primary flex-1 justify-center">{savingJob ? 'Saving...' : (editingJobId ? 'Save Changes' : 'Post Job')}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {shortlistTarget && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm">
          <div className="glass-strong rounded-[20px] w-full max-w-2xl relative shadow-2xl flex flex-col max-h-[85vh]">
            <div className="px-6 pt-6 md:px-7 md:pt-7 pb-3 shrink-0">
              <button onClick={() => setShortlistTarget(null)} className="absolute top-4 right-4 p-2 text-[#9FB3CE] hover:text-white hover:bg-white/5 rounded-lg"><X size={18} /></button>
              <p className="text-[#22D3EE] text-xs font-semibold uppercase tracking-wider mb-1 pr-10 break-words">{shortlistTarget.job.title}</p>
              <h2 className="text-xl md:text-2xl font-bold text-[#E6EDF7] mb-2 pr-10">Shortlist &amp; Send Invitation</h2>
              <p className="text-[#9FB3CE] text-sm break-words">From: venkatanarasimhulu021@gmail.com - To: {shortlistTarget.applicant.email}</p>
            </div>

            <form onSubmit={submitShortlist} className="flex flex-col min-h-0 flex-1">
              <div className="px-6 md:px-7 pb-4 space-y-4 overflow-y-auto max-h-[85vh] flex-1 min-h-0">
                {shortlistMsg.text && <div className={`text-sm px-4 py-3 rounded-xl border ${shortlistMsg.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-red-500/10 border-red-500/30 text-red-300'}`}>{shortlistMsg.text}</div>}
                <div>
                  <label className="label">Recipient</label>
                  <div className="input-field !py-2.5 bg-white/[0.03] text-[#E6EDF7] break-words">{shortlistTarget.applicant.candidateName} ({shortlistTarget.applicant.email})</div>
                </div>
                <div>
                  <label className="label">Subject</label>
                  <input value={shortlistForm.subject} onChange={(e) => setShortlistForm({ ...shortlistForm, subject: e.target.value })} className="input-field" />
                </div>
                <div>
                  <label className="label">Message</label>
                  <textarea value={shortlistForm.message} onChange={(e) => setShortlistForm({ ...shortlistForm, message: e.target.value })} rows={10} className="input-field resize-y font-[inherit]" />
                </div>
              </div>
              <div className="px-6 md:px-7 py-4 border-t border-white/10 flex items-center gap-3 shrink-0">
                <button type="button" onClick={() => setShortlistTarget(null)} className="btn-secondary flex-1 justify-center !py-2.5 text-sm whitespace-nowrap" disabled={shortlistLoading}>Cancel</button>
                <button type="submit" className="btn-primary flex-1 justify-center !py-2.5 text-sm whitespace-nowrap" disabled={shortlistLoading}>{shortlistLoading ? 'Sending...' : 'Send & Shortlist'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
