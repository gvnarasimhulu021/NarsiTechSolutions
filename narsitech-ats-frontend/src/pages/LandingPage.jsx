import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Clock, ArrowRight } from 'lucide-react';
import { api } from '../api';

function ScoreRing({ score }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const pct = score / 100;
  return (
    <div className="relative w-[110px] h-[110px] shrink-0">
      <svg className="w-[110px] h-[110px] -rotate-90" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r={r} stroke="rgba(255,255,255,0.1)" strokeWidth="8" fill="none" />
        <circle cx="50" cy="50" r={r} stroke="url(#scoreGrad)" strokeWidth="8" fill="none"
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />
        <defs>
          <linearGradient id="scoreGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#22D3EE" />
            <stop offset="100%" stopColor="#3B82F6" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-[26px] font-bold text-white">{score}%</span>
      </div>
    </div>
  );
}

export default function LandingPage() {
  const [jobs, setJobs] = useState([]);
  const [loadingJobs, setLoadingJobs] = useState(true);

  useEffect(() => {
    api.get('/api/jobs')
      .then((res) => setJobs(res.data || []))
      .catch(() => setJobs([]))
      .finally(() => setLoadingJobs(false));
  }, []);

  const displayJobs = jobs.slice(0, 3);

  return (
    <main className="pt-24">
      <section className="px-6 pb-10">
        <div className="max-w-[1280px] mx-auto flex flex-col lg:flex-row gap-10 items-center py-10 lg:py-16">
          <div className="flex-1">
            <span className="inline-block px-3 py-1 rounded-full text-xs bg-[#22D3EE]/15 text-[#67E8F9] mb-4">AI-powered hiring, 2026</span>
            <h1 className="text-5xl lg:text-[56px] leading-[1.08] font-bold text-[#E6EDF7] mb-5">
              Your Career Partner &amp; <span className="text-[#22D3EE]">Friend of Job</span>
            </h1>
            <p className="text-[#9FB3CE] text-[17px] leading-7 max-w-[500px] mb-8">
              Apply in one click. Recruiters see every resume scored and ranked by our hybrid AI ATS engine.
            </p>
            <div className="flex flex-wrap gap-4">
              <a href="#jobs" className="btn-primary">Explore Open Jobs</a>
            </div>
          </div>

          <div className="w-full lg:w-[430px] glass rounded-[20px] p-6">
            <div className="flex items-center gap-5">
              <ScoreRing score={94} />
              <div>
                <p className="font-bold text-[#E6EDF7] text-lg">Aarav Mehta</p>
                <p className="text-[#9FB3CE] text-sm">Java Backend Developer</p>
                <span className="inline-block mt-2 px-2.5 py-1 rounded-full text-xs bg-[#22C55E]/15 text-[#4ADE80]">Excellent match</span>
              </div>
            </div>
            <div className="mt-5">
              <p className="text-[#9FB3CE] text-xs mb-2">Matched skills</p>
              <div className="flex flex-wrap gap-1.5">
                {['Java', 'Spring Boot', 'PostgreSQL', 'React', 'REST'].map(s => (
                  <span key={s} className="px-2.5 py-1 rounded-full text-xs bg-[#22D3EE]/15 text-[#67E8F9]">{s}</span>
                ))}
              </div>
            </div>
            <div className="mt-4">
              <p className="text-[#9FB3CE] text-xs mb-2">Missing</p>
              <span className="px-2.5 py-1 rounded-full text-xs bg-[#EF4444]/15 text-[#FCA5A5]">Kubernetes</span>
            </div>
            <p className="mt-4 text-sm text-[#E6EDF7]">Strong backend fit; add container orchestration experience.</p>
          </div>
        </div>
      </section>

      <section id="jobs" className="px-6 pb-20">
        <div className="max-w-[1280px] mx-auto">
          <h2 className="text-2xl font-bold text-[#E6EDF7] mb-1.5">Live open jobs</h2>
          <p className="text-[#9FB3CE] text-sm mb-6">Browse active roles before you log in.</p>

          {loadingJobs ? (
            <div className="grid md:grid-cols-3 gap-5">
              {[1,2,3].map(i => <div key={i} className="glass rounded-[20px] h-52 animate-pulse" />)}
            </div>
          ) : displayJobs.length === 0 ? (
            <div className="glass rounded-[20px] p-10 text-center text-[#9FB3CE]">
              No open roles right now. Check back soon.
            </div>
          ) : (
            <div className="grid md:grid-cols-3 gap-5">
              {displayJobs.map((job) => (
                <div key={job.id} className="glass rounded-[20px] p-5 flex flex-col">
                  <h3 className="text-[17px] font-semibold text-[#E6EDF7]">{job.title}</h3>
                  <p className="text-[#9FB3CE] text-sm mt-1.5 mb-3 flex items-center gap-2">
                    <span className="inline-flex items-center gap-1"><MapPin size={13} /> {job.location || 'India'}</span>
                    {job.experienceLevel && <span className="inline-flex items-center gap-1"><Clock size={13} /> {job.experienceLevel}</span>}
                  </p>
                  <div className="flex flex-wrap gap-1.5 mb-4">
                    {(job.requiredSkills || '').split(',').map(s => s.trim()).filter(Boolean).slice(0,3).map(skill => (
                      <span key={skill} className="px-2.5 py-1 rounded-full text-xs bg-[#22D3EE]/15 text-[#67E8F9]">{skill}</span>
                    ))}
                  </div>
                  <div className="mt-auto pt-2">
                    <Link to="/register" className="btn-primary !py-2 !px-4 text-[13px] inline-flex">Apply Now</Link>
                  </div>
                </div>
              ))}
            </div>
          )}

          {jobs.length > 3 && (
            <div className="mt-6 text-center">
              <Link to="/register" className="inline-flex items-center gap-2 text-[#22D3EE] text-sm font-medium hover:underline">
                View all open roles <ArrowRight size={15} />
              </Link>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
