import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MapPin, Clock, Search, Upload, X, FileText, CheckCircle2 } from 'lucide-react';
import { api, getStoredUser, getErrorMessage } from '../api';

function StatusBadge({ status }) {
  const map = { APPLIED: 'badge-blue', SHORTLISTED: 'badge-green', REJECTED: 'badge-red' };
  return <span className={`badge ${map[status] || 'badge-slate'}`}>{status}</span>;
}

export default function CandidateDashboard({ view = 'jobs' }) {
  const user = getStoredUser();
  const navigate = useNavigate();
  const { jobId } = useParams();
  const [jobs, setJobs] = useState([]);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');

  const [selectedJob, setSelectedJob] = useState(null);
  const [phone, setPhone] = useState('');
  const [resume, setResume] = useState(null);
  const [applyLoading, setApplyLoading] = useState(false);
  const [applyError, setApplyError] = useState('');
  const [applySuccess, setApplySuccess] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [jobsRes, appsRes] = await Promise.all([
        api.get('/api/jobs'),
        api.get('/api/candidate/applications'),
      ]);
      setJobs(jobsRes.data || []);
      setApplications(appsRes.data || []);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadData(); }, []);

  const appliedJobIds = useMemo(() => new Set(applications.map(a => a.jobId)), [applications]);
  const detailJob = useMemo(() => jobs.find(job => String(job.id) === jobId), [jobs, jobId]);
  const filteredJobs = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return jobs;
    return jobs.filter(j =>
      (j.title || '').toLowerCase().includes(q) ||
      (j.location || '').toLowerCase().includes(q) ||
      (j.requiredSkills || '').toLowerCase().includes(q)
    );
  }, [jobs, query]);

  const openApply = (job) => { setSelectedJob(job); setPhone(''); setResume(null); setApplyError(''); setApplySuccess(''); };
  const closeApply = () => { if (!applyLoading) setSelectedJob(null); };

  const onFilePick = (file) => {
    if (!file) return;
    const name = file.name.toLowerCase();
    if (!name.endsWith('.pdf') && !name.endsWith('.docx')) { setApplyError('Please upload a PDF or DOCX resume.'); return; }
    if (file.size > 5 * 1024 * 1024) { setApplyError('File is too large. Maximum size is 5MB.'); return; }
    setApplyError(''); setResume(file);
  };

  const submitApplication = async (e) => {
    e.preventDefault();
    if (!resume) { setApplyError('Please attach your resume (PDF or DOCX).'); return; }
    setApplyLoading(true); setApplyError('');
    try {
      const form = new FormData();
      form.append('phone', phone);
      form.append('resume', resume);
      await api.post(`/api/jobs/${selectedJob.id}/apply`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
      setApplySuccess('Application submitted successfully.');
      await loadData();
      setTimeout(() => { setSelectedJob(null); navigate('/candidate/applications'); }, 1200);
    } catch (err) {
      setApplyError(getErrorMessage(err, 'Failed to submit application.'));
    } finally { setApplyLoading(false); }
  };

  return (
    <main className="pt-24 pb-16 px-6 min-h-screen">
      <div className="max-w-[1280px] mx-auto">
        <div className="flex items-end justify-between gap-6 mb-8">
          <div>
            <p className="text-[#9FB3CE] text-sm mb-1">
              {view === 'applications' ? 'Candidate Portal' : view === 'details' ? 'Job Details' : 'Job Board'}
            </p>
            <h1 className="text-3xl md:text-4xl font-bold text-[#E6EDF7]">
              {view === 'applications' ? 'My Applications' : view === 'details' ? detailJob?.title || 'Job Details' : 'Find your next role'}
            </h1>
          </div>
          <div className="flex items-center gap-4">
            {view !== 'jobs' && <Link to="/candidate/jobs" className="text-sm text-[#22D3EE] hover:underline">← Back to Job Board</Link>}
            <div className="hidden md:block text-sm text-[#9FB3CE]">{user?.fullName?.split(' ')[0]}</div>
          </div>
        </div>

        {view === 'details' && (
          loading ? (
            <div className="glass rounded-[20px] p-8 text-[#9FB3CE]">Loading job details...</div>
          ) : !detailJob ? (
            <div className="glass rounded-[20px] p-8 text-center">
              <h2 className="text-lg font-semibold text-[#E6EDF7]">Job not found</h2>
              <p className="text-sm text-[#9FB3CE] mt-2">This opening may have closed or been removed.</p>
              <Link to="/candidate/jobs" className="btn-primary mt-5">Browse open jobs</Link>
            </div>
          ) : (
            <article className="glass rounded-[20px] p-6 md:p-8 max-w-4xl">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-5">
                <div>
                  <p className="text-[#22D3EE] text-xs font-semibold uppercase tracking-wider mb-2">NarsiTech Solutions</p>
                  <h2 className="text-2xl md:text-3xl font-bold text-[#E6EDF7]">{detailJob.title}</h2>
                  <div className="flex flex-wrap gap-x-5 gap-y-2 mt-4 text-sm text-[#C9D7E8]">
                    <span className="inline-flex items-center gap-2"><MapPin size={15} />{detailJob.location || 'India'}</span>
                    {detailJob.experienceLevel && <span className="inline-flex items-center gap-2"><Clock size={15} />{detailJob.experienceLevel}</span>}
                  </div>
                </div>
                {appliedJobIds.has(detailJob.id) ? (
                  <span className="badge badge-green">Applied</span>
                ) : (
                  <button onClick={() => openApply(detailJob)} className="btn-primary shrink-0">Apply Now</button>
                )}
              </div>

              {detailJob.requiredSkills && (
                <div className="mt-7">
                  <h3 className="text-sm font-semibold text-[#E6EDF7] mb-3">Required skills</h3>
                  <div className="flex flex-wrap gap-2">
                    {detailJob.requiredSkills.split(',').map(skill => skill.trim()).filter(Boolean).map(skill => (
                      <span key={skill} className="px-3 py-1.5 rounded-full text-xs bg-[#22D3EE]/15 text-[#67E8F9] border border-[#22D3EE]/20">{skill}</span>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-7 border-t border-white/10 pt-6">
                <h3 className="text-sm font-semibold text-[#E6EDF7] mb-3">Job description</h3>
                <p className="text-sm leading-7 text-[#C9D7E8] whitespace-pre-line">{detailJob.description}</p>
              </div>
            </article>
          )
        )}

        {view === 'jobs' && (
          <>
            <div className="mb-6 relative max-w-md">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#7f93aa]" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} className="input-field !pl-9" placeholder="Search role, location, skill..." />
            </div>

            {loading ? (
              <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">{[1,2,3].map(i => <div key={i} className="glass rounded-[20px] h-52 animate-pulse" />)}</div>
            ) : filteredJobs.length === 0 ? (
              <div className="glass rounded-[20px] p-10 text-center text-[#9FB3CE]">No open jobs found.</div>
            ) : (
              <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
                {filteredJobs.map((job) => {
                  const applied = appliedJobIds.has(job.id);
                  return (
                    <div key={job.id} className="glass rounded-[20px] p-5 flex flex-col">
                      <div className="flex items-start justify-between gap-3">
                        <Link to={`/candidate/jobs/${job.id}`} className="text-left text-[17px] font-semibold text-[#E6EDF7] hover:text-[#67E8F9]">
                          {job.title}
                        </Link>
                        {applied && <span className="badge badge-green shrink-0">Applied</span>}
                      </div>
                      <p className="text-[#9FB3CE] text-sm mt-1.5 mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="inline-flex items-center gap-1"><MapPin size={13} /> {job.location || 'India'}</span>
                        {job.experienceLevel && <span className="inline-flex items-center gap-1"><Clock size={13} /> {job.experienceLevel}</span>}
                      </p>
                      <div className="flex flex-wrap gap-1.5 mb-5">
                        {(job.requiredSkills || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 4).map(skill => (
                          <span key={skill} className="px-2.5 py-1 rounded-full text-xs bg-[#22D3EE]/15 text-[#67E8F9]">{skill}</span>
                        ))}
                      </div>
                      <div className="mt-auto">
                        <Link to={`/candidate/jobs/${job.id}`} className="inline-block text-sm text-[#22D3EE] hover:underline mb-3">
                          View job details
                        </Link>
                        {applied ? (
                          <button disabled className="btn-secondary !py-2 !px-4 text-sm opacity-60 cursor-not-allowed">Applied</button>
                        ) : (
                          <button onClick={() => openApply(job)} className="btn-primary !py-2 !px-4 text-sm">Apply Now</button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {view === 'applications' && (
          <div>
            <div className="glass rounded-[20px] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-[#9FB3CE] border-b border-white/10">
                      <th className="px-5 py-4 font-medium text-xs tracking-wide">JOB</th>
                      <th className="px-5 py-4 font-medium text-xs tracking-wide">COMPANY</th>
                      <th className="px-5 py-4 font-medium text-xs tracking-wide">APPLIED</th>
                      <th className="px-5 py-4 font-medium text-xs tracking-wide">STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr><td colSpan="4" className="px-5 py-10 text-center text-[#9FB3CE]">Loading...</td></tr>
                    ) : applications.length === 0 ? (
                      <tr><td colSpan="4" className="px-5 py-10 text-center text-[#9FB3CE]">No applications yet.</td></tr>
                    ) : applications.map((app) => (
                      <tr key={app.id} className="border-b border-white/5 last:border-0">
                        <td className="px-5 py-4 text-[#E6EDF7] font-medium">{app.jobTitle}</td>
                        <td className="px-5 py-4 text-[#9FB3CE]">{app.company || 'NarsiTech'}</td>
                        <td className="px-5 py-4 text-[#9FB3CE]">{app.appliedAt ? new Date(app.appliedAt).toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric' }) : '-'}</td>
                        <td className="px-5 py-4"><StatusBadge status={app.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <p className="text-xs text-[#9FB3CE] mt-4">Scores and screening details are visible to recruiters only.</p>
          </div>
        )}
      </div>

      {selectedJob && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="glass-strong rounded-[20px] w-full max-w-[560px] p-6 md:p-7 relative shadow-2xl max-h-[90vh] overflow-y-auto">
            <button onClick={closeApply} className="absolute top-4 right-4 p-2 text-[#9FB3CE] hover:text-white hover:bg-white/5 rounded-lg"><X size={18} /></button>
            <p className="text-[#22D3EE] text-xs font-semibold uppercase tracking-wider mb-1">Apply</p>
            <h2 className="text-2xl font-bold text-[#E6EDF7] mb-1 pr-8">Apply: {selectedJob.title}</h2>
            <p className="text-[#9FB3CE] text-sm mb-6">{selectedJob.location || 'India'} {selectedJob.experienceLevel ? `- ${selectedJob.experienceLevel}` : ''}</p>

            {applySuccess ? (
              <div className="py-8 text-center">
                <div className="w-14 h-14 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto mb-4"><CheckCircle2 className="text-emerald-400" size={28} /></div>
                <h3 className="text-lg font-semibold text-white mb-2">Application Submitted</h3>
                <p className="text-[#9FB3CE] text-sm">{applySuccess}</p>
              </div>
            ) : (
              <form onSubmit={submitApplication} className="space-y-4">
                {applyError && <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-sm px-4 py-3 rounded-xl">{applyError}</div>}
                <div>
                  <label className="label">Full name</label>
                  <input value={user?.fullName || ''} disabled className="input-field opacity-70 cursor-not-allowed" />
                </div>
                <div>
                  <label className="label">Email</label>
                  <input value={user?.email || ''} disabled className="input-field opacity-70 cursor-not-allowed" />
                </div>
                <div>
                  <label className="label" htmlFor="phone">Phone</label>
                  <input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} className="input-field" placeholder="+91 XXXXX XXXXX" />
                </div>
                <div>
                  <label className="label">Drop resume here <span className="text-[#9FB3CE] font-normal">(PDF or DOCX, max 5 MB)</span></label>
                  <div
                    onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={(e) => { e.preventDefault(); setDragOver(false); onFilePick(e.dataTransfer.files?.[0]); }}
                    className={`rounded-xl border border-dashed p-6 text-center transition-colors ${dragOver ? 'border-[#22D3EE] bg-[#22D3EE]/5' : 'border-white/20 bg-white/[0.03]'}`}
                  >
                    {resume ? (
                      <div className="flex items-center justify-between gap-3 text-left">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-lg bg-[#22D3EE]/10 border border-[#22D3EE]/20 flex items-center justify-center flex-shrink-0"><FileText className="text-[#22D3EE]" size={18} /></div>
                          <div className="min-w-0"><p className="text-sm text-white font-medium truncate">{resume.name}</p><p className="text-xs text-[#9FB3CE]">{(resume.size / 1024).toFixed(0)} KB</p></div>
                        </div>
                        <button type="button" onClick={() => setResume(null)} className="text-[#9FB3CE] hover:text-white p-1"><X size={16} /></button>
                      </div>
                    ) : (
                      <>
                        <Upload className="mx-auto text-[#9FB3CE] mb-2" size={22} />
                        <p className="text-sm text-[#E6EDF7] mb-1">Drop resume here</p>
                        <p className="text-xs text-[#9FB3CE] mb-3">PDF or DOCX, max 5 MB</p>
                        <label className="btn-secondary !py-2 !px-4 text-sm cursor-pointer inline-flex">
                          Choose File
                          <input type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="hidden" onChange={(e) => onFilePick(e.target.files?.[0])} />
                        </label>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={closeApply} className="btn-secondary flex-1 justify-center" disabled={applyLoading}>Cancel</button>
                  <button type="submit" className="btn-primary flex-1 justify-center" disabled={applyLoading}>{applyLoading ? 'Submitting...' : 'Submit Application'}</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
