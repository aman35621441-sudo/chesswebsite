import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  Eye,
  EyeOff,
  GraduationCap,
  Mail,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Trash2,
  Users,
  Video,
} from 'lucide-react';
import { ckcService } from '../../services/ckcService';
import { AdminAcademyStateResponse, AdminWaitlistRow } from '../../types/ckc';

interface AdminAcademyViewProps {
  onToast: (msg: string) => void;
  onError: (msg: string) => void;
}

type AcademySubTab =
  | 'courses'
  | 'curriculum'
  | 'batches'
  | 'live_studio'
  | 'enrollments'
  | 'assignments'
  | 'attendance'
  | 'phase2'
  | 'analytics'
  | 'waitlist';

export const AdminAcademyView: React.FC<AdminAcademyViewProps> = ({ onToast, onError }) => {
  const [subTab, setSubTab] = useState<AcademySubTab>('live_studio');
  const [data, setData] = useState<AdminAcademyStateResponse | null>(null);
  const [loading, setLoading] = useState(false);

  // Course form
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [courseTitle, setCourseTitle] = useState('');
  const [courseLevel, setCourseLevel] = useState('Beginner');
  const [courseDesc, setCourseDesc] = useState('');
  const [courseWeeks, setCourseWeeks] = useState(4);
  const [courseSessions, setCourseSessions] = useState(12);
  const [courseFee, setCourseFee] = useState(1500);
  const [courseMrp, setCourseMrp] = useState('');
  const [courseBannerUrl, setCourseBannerUrl] = useState('');
  const [courseExpiryDate, setCourseExpiryDate] = useState('');
  const [courseCoachName, setCourseCoachName] = useState('');
  const [courseStatus, setCourseStatus] = useState('active');
  const [coursePublished, setCoursePublished] = useState(true);

  // Batch form
  const [batchCourseId, setBatchCourseId] = useState('');
  const [batchName, setBatchName] = useState('');
  const [coachName, setCoachName] = useState('');
  const [coachEmail, setCoachEmail] = useState('');
  const [scheduleText, setScheduleText] = useState('Mon / Wed / Fri • 6:00 PM IST');
  const [maxSeats, setMaxSeats] = useState(20);
  const [creatingBatch, setCreatingBatch] = useState(false);
  const [batchFormError, setBatchFormError] = useState('');

  // Live RTMP Studio state
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [rtmpIngestUrl, setRtmpIngestUrl] = useState('rtmp://live.chessknightclub.in/live');
  const [rtmpStreamKey, setRtmpStreamKey] = useState('');
  const [playbackUrl, setPlaybackUrl] = useState('');
  const [liveTopic, setLiveTopic] = useState('');
  const [liveNotes, setLiveNotes] = useState('');
  const [showKey, setShowKey] = useState(false);

  // Enrollment form
  const [enrollBatchId, setEnrollBatchId] = useState('');
  const [batchStartDate, setBatchStartDate] = useState('');
  const [studentName, setStudentName] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [studentPhone, setStudentPhone] = useState('');
  const [studentCkcId, setStudentCkcId] = useState('');

  // Attendance form
  const [attBatchId, setAttBatchId] = useState('');
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));
  const [attTopic, setAttTopic] = useState('');

  // Curriculum Builder state
  const [modCourseId, setModCourseId] = useState('');
  const [modTitle, setModTitle] = useState('');
  const [lesModuleId, setLesModuleId] = useState('');
  const [lesTitle, setLesTitle] = useState('');
  const [lesType, setLesType] = useState<'video' | 'live' | 'text' | 'interactive'>('video');
  const [lesObjective, setLesObjective] = useState('');
  const [lesContent, setLesContent] = useState('');
  const [lesVideoUrl, setLesVideoUrl] = useState('');

  // Assignments & Grading state
  const [asgBatchId, setAsgBatchId] = useState('');
  const [asgTitle, setAsgTitle] = useState('');
  const [asgInstructions, setAsgInstructions] = useState('');
  const [asgDueDate, setAsgDueDate] = useState('');
  const [gradeMarks, setGradeMarks] = useState<Record<string, number>>({});
  const [gradeFeedback, setGradeFeedback] = useState<Record<string, string>>({});

  // Phase 2 forms: Puzzle, Library, Coupon
  const [puzTitle, setPuzTitle] = useState('');
  const [puzMotif, setPuzMotif] = useState('fork');
  const [puzFen, setPuzFen] = useState('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4');
  const [puzMove, setPuzMove] = useState('h5f7');
  const [libTitle, setLibTitle] = useState('');
  const [libType, setLibType] = useState('pdf');
  const [libUrl, setLibUrl] = useState('');
  const [cpnCode, setCpnCode] = useState('');
  const [cpnVal, setCpnVal] = useState(20);

  const load = async () => {
    setLoading(true);
    try {
      const res = await ckcService.adminApi.getAcademy();
      setData(res);
      if (res.courses.length > 0) {
        if (!batchCourseId) setBatchCourseId(res.courses[0].id);
        if (!modCourseId) setModCourseId(res.courses[0].id);
      }
      if (res.modules.length > 0 && !lesModuleId) setLesModuleId(res.modules[0].id);
      if (res.batches.length > 0) {
        const activeId = selectedBatchId || res.batches[0].id;
        setSelectedBatchId(activeId);
        if (!enrollBatchId) setEnrollBatchId(res.batches[0].id);
        if (!attBatchId) setAttBatchId(res.batches[0].id);
        if (!asgBatchId) setAsgBatchId(res.batches[0].id);
        const b = res.batches.find((x) => x.id === activeId);
        if (b) {
          setRtmpIngestUrl(b.rtmp_ingest_url || 'rtmp://live.chessknightclub.in/live');
          setRtmpStreamKey(b.rtmp_stream_key || '');
          setPlaybackUrl(b.playback_url || '');
          setLiveTopic(b.live_topic || '');
          setLiveNotes(b.live_notes || '');
        }
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load Academy data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSelectStudioBatch = (id: string) => {
    setSelectedBatchId(id);
    const b = data?.batches.find((x) => x.id === id);
    if (b) {
      setRtmpIngestUrl(b.rtmp_ingest_url || 'rtmp://live.chessknightclub.in/live');
      setRtmpStreamKey(b.rtmp_stream_key || '');
      setPlaybackUrl(b.playback_url || '');
      setLiveTopic(b.live_topic || '');
      setLiveNotes(b.live_notes || '');
    }
  };

  const resetCourseForm = () => {
    setEditingCourseId(null);
    setCourseTitle('');
    setCourseLevel('Beginner');
    setCourseDesc('');
    setCourseWeeks(4);
    setCourseSessions(12);
    setCourseFee(1500);
    setCourseMrp('');
    setCourseBannerUrl('');
    setCourseExpiryDate('');
    setCourseCoachName('');
    setCourseStatus('active');
    setCoursePublished(true);
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        title: courseTitle,
        level: courseLevel,
        description: courseDesc,
        durationWeeks: courseWeeks,
        sessionsCount: courseSessions,
        feeInr: courseFee,
        mrpInr: courseMrp ? Number(courseMrp) : null,
        bannerUrl: courseBannerUrl.trim() || undefined,
        expiryDate: courseExpiryDate || undefined,
        coachName: courseCoachName.trim() || undefined,
        status: courseStatus,
        isPublished: coursePublished,
      };
      if (editingCourseId) {
        await ckcService.adminApi.updateAcademyCourse(editingCourseId, payload);
        onToast('Academy course updated.');
      } else {
        await ckcService.adminApi.createAcademyCourse(payload);
        onToast('Academy course created.');
      }
      resetCourseForm();
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save course.');
    }
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBatchFormError('');
    const effectiveCourseId = batchCourseId || data?.courses[0]?.id || '';
    if (!effectiveCourseId) {
      const msg = 'Please create or select a course first.';
      setBatchFormError(msg);
      onError(msg);
      return;
    }
    if (!batchName.trim() || !coachName.trim()) {
      const msg = 'Batch Name and Coach Name are required.';
      setBatchFormError(msg);
      onError(msg);
      return;
    }
    setCreatingBatch(true);
    try {
      await ckcService.adminApi.createAcademyBatch({
        courseId: effectiveCourseId,
        name: batchName.trim(),
        coachName: coachName.trim(),
        coachEmail: coachEmail.trim() || undefined,
        scheduleText: scheduleText.trim() || 'Mon / Wed / Fri • 6:00 PM IST',
        startDate: batchStartDate || undefined,
        maxSeats: Number(maxSeats) || 20,
      });
      setBatchName('');
      setBatchStartDate('');
      onToast('Batch & RTMP stream credentials created.');
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create batch.';
      setBatchFormError(msg);
      onError(msg);
    } finally {
      setCreatingBatch(false);
    }
  };

  const handleStartCourse = async (courseId: string, currentStatus?: string) => {
    const nextStatus = currentStatus === 'active' ? 'upcoming' : 'active';
    try {
      await ckcService.adminApi.updateAcademyCourse(courseId, {
        status: nextStatus,
        isPublished: true,
      });
      onToast(nextStatus === 'active' ? 'Course started and published!' : 'Course set to upcoming.');
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update course status.');
    }
  };

  const handleDeleteCourse = async (courseId: string, title: string) => {
    if (!window.confirm(`Delete course "${title}" and its linked batches/modules?`)) return;
    try {
      await ckcService.adminApi.deleteAcademyCourse(courseId);
      onToast(`Deleted course "${title}".`);
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete course.');
    }
  };

  const handleDeleteBatch = async (batchId: string, name: string) => {
    if (!window.confirm(`Delete batch "${name}"?`)) return;
    try {
      await ckcService.adminApi.deleteAcademyBatch(batchId);
      onToast(`Deleted batch "${name}".`);
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete batch.');
    }
  };

  const handleDeleteModule = async (moduleId: string, title: string) => {
    if (!window.confirm(`Delete curriculum module "${title}"?`)) return;
    try {
      await ckcService.adminApi.deleteAcademyModule(moduleId);
      onToast(`Deleted module "${title}".`);
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete module.');
    }
  };

  const handleDeleteLesson = async (lessonId: string, title: string) => {
    if (!window.confirm(`Delete lesson "${title}"?`)) return;
    try {
      await ckcService.adminApi.deleteAcademyLesson(lessonId);
      onToast(`Deleted lesson "${title}".`);
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete lesson.');
    }
  };

  const handleLiveAction = async (liveStatus: 'live' | 'scheduled' | 'offline' | 'ended') => {
    if (!selectedBatchId) return;
    try {
      await ckcService.adminApi.setBatchLiveState(selectedBatchId, {
        liveStatus,
        rtmpIngestUrl,
        rtmpStreamKey,
        playbackUrl,
        liveTopic,
        liveNotes,
      });
      onToast(`Batch stream set to ${liveStatus.toUpperCase()}.`);
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update live class.');
    }
  };

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    const batch = data?.batches.find((b) => b.id === enrollBatchId);
    if (!batch) {
      onError('Please create/select a batch first.');
      return;
    }
    try {
      await ckcService.adminApi.createAcademyEnrollment({
        batchId: batch.id,
        courseId: batch.course_id,
        studentName,
        studentEmail,
        studentPhone: studentPhone || undefined,
        ckcPlayerId: studentCkcId || undefined,
      });
      setStudentName('');
      setStudentEmail('');
      setStudentPhone('');
      setStudentCkcId('');
      onToast('Student enrolled in batch.');
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to enroll student.');
    }
  };

  const handleMarkAttendance = async (
    enrollmentId: string,
    status: 'present' | 'absent' | 'late' | 'excused'
  ) => {
    try {
      await ckcService.adminApi.markAcademyAttendance({
        batchId: attBatchId,
        enrollmentId,
        sessionDate: attDate,
        sessionTopic: attTopic || undefined,
        status,
      });
      onToast(`Marked ${status}.`);
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to mark attendance.');
    }
  };

  const courses = data?.courses ?? [];
  const batches = data?.batches ?? [];
  const enrollments = data?.enrollments ?? [];
  const attendance = data?.attendance ?? [];
  const modules = data?.modules ?? [];
  const lessons = data?.lessons ?? [];
  const assignments = data?.assignments ?? [];
  const submissions = data?.submissions ?? [];
  const waitlist = data?.waitlist ?? [];
  const selectedBatch = batches.find((b) => b.id === selectedBatchId);

  const exportAttendanceCsv = () => {
    const rows = [
      ['Date', 'Batch ID', 'Enrollment ID', 'Topic', 'Status'].join(','),
      ...attendance.map((a) =>
        [a.session_date, a.batch_id, a.enrollment_id, `"${(a.session_topic || '').replaceAll('"', '""')}"`, a.status].join(',')
      ),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = u;
    a.download = `ckc-academy-attendance-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(u);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'live_studio', label: 'Live RTMP Studio', icon: Radio },
            { id: 'courses', label: `Courses (${courses.length})`, icon: GraduationCap },
            { id: 'curriculum', label: `Curriculum (${lessons.length})`, icon: BookOpen },
            { id: 'batches', label: `Batches & Coaches (${batches.length})`, icon: Video },
            { id: 'enrollments', label: `Students (${enrollments.length})`, icon: Users },
            { id: 'assignments', label: `Homework (${assignments.length})`, icon: ClipboardList },
            { id: 'attendance', label: 'Attendance', icon: CheckCircle2 },
            { id: 'phase2', label: 'Puzzles, Library & Certs', icon: BookOpen },
            { id: 'analytics', label: 'Analytics & Settings', icon: GraduationCap },
            { id: 'waitlist', label: `Waitlist (${waitlist.length})`, icon: Users },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id as AcademySubTab)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  subTab === t.id
                    ? 'bg-[#6D4AFF] text-white'
                    : 'border border-[#EAECF0] bg-[#F9FAFB] text-[#475467] hover:bg-[#F2F4F7]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {t.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-3 py-1.5 text-xs text-[#101828] hover:bg-[#F2F4F7]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {/* LIVE RTMP STUDIO */}
      {subTab === 'live_studio' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h4 className="font-display text-base font-bold text-[#101828]">
                Coach Live Class RTMP Studio
              </h4>
              {selectedBatch && (
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono-id text-[10px] font-bold uppercase ${
                    selectedBatch.live_status === 'live'
                      ? 'bg-rose-500 text-white animate-pulse'
                      : 'bg-[#F9FAFB] text-[#475467]'
                  }`}
                >
                  {selectedBatch.live_status}
                </span>
              )}
            </div>

            {batches.length === 0 ? (
              <p className="text-[#667085]">
                Create a Course and a Batch first to configure and start a Live RTMP class.
              </p>
            ) : (
              <>
                <div>
                  <label className="text-[#667085]">Select Batch *</label>
                  <select
                    value={selectedBatchId}
                    onChange={(e) => handleSelectStudioBatch(e.target.value)}
                    className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2 text-xs"
                  >
                    {batches.map((b) => (
                      <option key={b.id} value={b.id} className="bg-[#F9FAFB] text-[#101828]">
                        {b.name} — Coach: {b.coach_name} ({b.live_status})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[#667085]">RTMP Ingest Server URL (for OBS / Larix / Prism)</label>
                  <div className="mt-1 flex gap-2">
                    <input
                      value={rtmpIngestUrl}
                      onChange={(e) => setRtmpIngestUrl(e.target.value)}
                      className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none font-mono-id w-full rounded-xl px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(rtmpIngestUrl);
                        onToast('RTMP URL copied!');
                      }}
                      className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 text-[#101828]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-[#667085]">RTMP Stream Key (Coach Only — Never Shown to Students)</label>
                  <div className="mt-1 flex gap-2">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={rtmpStreamKey}
                      onChange={(e) => setRtmpStreamKey(e.target.value)}
                      className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none font-mono-id w-full rounded-xl px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((s) => !s)}
                      className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 text-[#101828]"
                    >
                      {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(rtmpStreamKey);
                        onToast('Stream Key copied!');
                      }}
                      className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 text-[#101828]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-[#667085]">Student Playback URL (HLS .m3u8 or Cloudflare/YouTube Embed URL)</label>
                  <input
                    value={playbackUrl}
                    onChange={(e) => setPlaybackUrl(e.target.value)}
                    placeholder="https://customer-xxx.cloudflarestream.com/.../manifest/video.m3u8"
                    className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="text-[#667085]">Live Session Topic</label>
                  <input
                    value={liveTopic}
                    onChange={(e) => setLiveTopic(e.target.value)}
                    placeholder="e.g. Sicilian Defense & Tactical Motifs"
                    className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="text-[#667085]">Coach Notes / PGN / Homework</label>
                  <textarea
                    rows={2}
                    value={liveNotes}
                    onChange={(e) => setLiveNotes(e.target.value)}
                    placeholder="Notes shown to enrolled students during the live class..."
                    className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2 text-xs"
                  />
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleLiveAction('live')}
                    className="rounded-full bg-rose-500 px-5 py-2 font-bold text-white hover:bg-rose-600"
                  >
                    Go Live Now
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLiveAction('scheduled')}
                    className="rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-4 py-2 font-semibold text-[#101828] hover:bg-[#F2F4F7]"
                  >
                    Save Schedule
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLiveAction('ended')}
                    className="rounded-full border border-[#D0D5DD] bg-white px-4 py-2 font-semibold text-[#344054] hover:bg-[#F9FAFB] hover:text-[#101828]"
                  >
                    End Class
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void ckcService.adminApi
                        .sendBatchClassReminder(selectedBatchId, liveTopic || undefined)
                        .then((r) => onToast(`Sent class reminder to ${r.sentCount}/${r.totalEnrolled} students.`))
                        .catch((e) => onError(e instanceof Error ? e.message : 'Failed to send reminders.'));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-4 py-2 font-semibold text-[#101828] hover:bg-[#F2F4F7]"
                  >
                    <Mail className="h-3.5 w-3.5" /> Email Class Reminder
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5 text-xs space-y-3">
            <h4 className="font-display text-base font-bold text-[#101828]">How RTMP Live Class Works</h4>
            <ol className="list-decimal list-inside space-y-2 text-[#475467]">
              <li>Select your Batch and copy the <strong>RTMP Ingest URL</strong> &amp; <strong>Stream Key</strong> into OBS Studio / Streamlabs / Larix.</li>
              <li>Paste your public/unlisted <strong>HLS (.m3u8)</strong> or embed playback URL into <strong>Student Playback URL</strong>.</li>
              <li>Click <strong>Go Live Now</strong>. Only students enrolled in that batch will immediately see the live video player &amp; coach notes inside their Student Portal.</li>
              <li>Click <strong>End Class</strong> when finished to hide the stream.</li>
            </ol>
          </div>
        </div>
      )}

      {/* COURSES */}
      {subTab === 'courses' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <form onSubmit={handleCreateCourse} className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5 space-y-3.5 text-xs">
            <div className="flex items-center justify-between">
              <h4 className="font-display text-base font-bold text-[#101828] flex items-center gap-1.5">
                <Plus className="h-4 w-4" /> {editingCourseId ? 'Edit Academy Course' : 'Create Academy Course'}
              </h4>
              {editingCourseId && (
                <button
                  type="button"
                  onClick={resetCourseForm}
                  className="rounded-full border border-[#EAECF0] px-3 py-1 text-[11px] text-[#475467] hover:text-[#101828]"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475467]">
                Course Title *
              </label>
              <input
                required
                placeholder="e.g. Chess 1200 Mastery Course"
                value={courseTitle}
                onChange={(e) => setCourseTitle(e.target.value)}
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">
                  Skill Level
                </label>
                <select
                  value={courseLevel}
                  onChange={(e) => setCourseLevel(e.target.value)}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
                >
                  <option value="Beginner" className="bg-[#F9FAFB]">Beginner</option>
                  <option value="Intermediate" className="bg-[#F9FAFB]">Intermediate</option>
                  <option value="Advanced" className="bg-[#F9FAFB]">Advanced</option>
                  <option value="Masterclass" className="bg-[#F9FAFB]">Masterclass</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">
                  Course Status
                </label>
                <select
                  value={courseStatus}
                  onChange={(e) => setCourseStatus(e.target.value)}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
                >
                  <option value="active" className="bg-[#F9FAFB]">Active (Open)</option>
                  <option value="upcoming" className="bg-[#F9FAFB]">Upcoming</option>
                  <option value="archived" className="bg-[#F9FAFB]">Archived</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">
                  Course Price (₹ INR) *
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="1500"
                  value={courseFee}
                  onChange={(e) => setCourseFee(Number(e.target.value))}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">
                  Original / MRP Price (₹ INR, Optional)
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="e.g. 2500"
                  value={courseMrp}
                  onChange={(e) => setCourseMrp(e.target.value)}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">
                  Duration (Weeks)
                </label>
                <input
                  type="number"
                  min={1}
                  placeholder="4"
                  value={courseWeeks}
                  onChange={(e) => setCourseWeeks(Number(e.target.value))}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">
                  Total Live / Video Sessions
                </label>
                <input
                  type="number"
                  min={1}
                  placeholder="12"
                  value={courseSessions}
                  onChange={(e) => setCourseSessions(Number(e.target.value))}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">
                  Lead Coach / Instructor (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. IM / FM Coach Name"
                  value={courseCoachName}
                  onChange={(e) => setCourseCoachName(e.target.value)}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">
                  Course Expiry / Enrollment Deadline
                </label>
                <input
                  type="date"
                  value={courseExpiryDate}
                  onChange={(e) => setCourseExpiryDate(e.target.value)}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475467]">
                Course Banner Image (Paste URL or Upload Image)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  placeholder="https://... or upload image below"
                  value={courseBannerUrl}
                  onChange={(e) => setCourseBannerUrl(e.target.value)}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none flex-1 rounded-xl px-3 py-2"
                />
                <label className="cursor-pointer rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[11px] font-semibold text-[#101828] hover:bg-[#F2F4F7]">
                  Upload Banner
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === 'string') setCourseBannerUrl(reader.result);
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
              </div>
              {courseBannerUrl && (
                <img
                  src={courseBannerUrl}
                  alt="Course banner preview"
                  className="mt-2 h-28 w-full rounded-xl border border-[#EAECF0] object-cover"
                />
              )}
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475467]">
                Course Description &amp; Syllabus Overview
              </label>
              <textarea
                rows={3}
                placeholder="Describe what students will learn, eligibility, and prerequisites..."
                value={courseDesc}
                onChange={(e) => setCourseDesc(e.target.value)}
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
              />
            </div>

            <label className="flex items-center gap-2 text-[11px] text-[#344054]">
              <input
                type="checkbox"
                checked={coursePublished}
                onChange={(e) => setCoursePublished(e.target.checked)}
                className="rounded border-[#D0D5DD] bg-white text-[#6D4AFF]"
              />
              Publish course on Website &amp; Student Portal
            </label>

            <button type="submit" className="rounded-full bg-[#6D4AFF] px-5 py-2 font-bold text-[#101828] hover:bg-zinc-200">
              {editingCourseId ? 'Save Course Changes' : 'Create Course'}
            </button>
          </form>

          <div className="space-y-3">
            {courses.map((c) => (
              <div key={c.id} className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] overflow-hidden rounded-2xl text-xs">
                {c.banner_url && (
                  <img
                    src={c.banner_url}
                    alt={c.title}
                    className="h-32 w-full object-cover border-b border-[#EAECF0]"
                  />
                )}
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2 font-semibold text-[#101828]">
                    <div>
                      <span>{c.title} ({c.level})</span>
                      {c.coach_name && (
                        <p className="text-[11px] font-normal text-[#667085]">Coach: {c.coach_name}</p>
                      )}
                    </div>
                    <div className="text-right">
                      <span>₹{c.fee_inr}</span>
                      {c.mrp_inr && c.mrp_inr > c.fee_inr && (
                        <span className="ml-1.5 text-[11px] text-[#667085] line-through">₹{c.mrp_inr}</span>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 text-[#667085]">
                    {c.duration_weeks} weeks • {c.sessions_count} sessions
                    {c.expiry_date ? ` • Expires: ${c.expiry_date}` : ''}
                    {' • '}
                    <span className={c.status === 'active' ? 'text-emerald-700 font-semibold' : 'text-amber-700'}>
                      {c.status === 'active' ? 'Started / Active' : c.status}
                    </span>
                    {!c.is_published ? ' • Draft' : ''}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleStartCourse(c.id, c.status)}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold ${
                        c.status === 'active'
                          ? 'border border-amber-400/40 bg-amber-50 text-amber-700 hover:bg-amber-50'
                          : 'bg-emerald-500 text-black hover:bg-emerald-400'
                      }`}
                    >
                      <Play className="h-3 w-3" />
                      {c.status === 'active' ? 'Pause Course' : 'Start Course'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCourseId(c.id);
                        setCourseTitle(c.title);
                        setCourseLevel(c.level);
                        setCourseDesc(c.description || '');
                        setCourseWeeks(c.duration_weeks);
                        setCourseSessions(c.sessions_count);
                        setCourseFee(c.fee_inr);
                        setCourseMrp(c.mrp_inr ? String(c.mrp_inr) : '');
                        setCourseBannerUrl(c.banner_url || '');
                        setCourseExpiryDate(c.expiry_date || '');
                        setCourseCoachName(c.coach_name || '');
                        setCourseStatus(c.status || 'active');
                        setCoursePublished(c.is_published !== false);
                      }}
                      className="rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-3 py-1 text-[11px] font-semibold text-[#101828] hover:bg-[#F2F4F7]"
                    >
                      Edit Course
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCourse(c.id, c.title)}
                      className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BATCHES & COACHES */}
      {subTab === 'batches' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <form onSubmit={handleCreateBatch} className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5 space-y-3 text-xs">
            <h4 className="font-display text-base font-bold text-[#101828] flex items-center gap-1.5">
              <Plus className="h-4 w-4" /> Create Batch &amp; Assign Coach
            </h4>
            {batchFormError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-700">
                {batchFormError}
              </div>
            )}
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Course *</label>
              <select value={batchCourseId || courses[0]?.id || ''} onChange={(e) => setBatchCourseId(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2">
                <option value="" className="bg-[#F9FAFB]">Select Course *</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id} className="bg-[#F9FAFB]">{c.title}</option>
                ))}
              </select>
              {courses.length === 0 && (
                <p className="mt-1 text-[11px] text-amber-700">No courses found. Create a course in the Courses tab first.</p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Batch Name *</label>
              <input required placeholder="e.g. Evening Batch A" value={batchName} onChange={(e) => setBatchName(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
            </div>
            {(data?.coaches?.length ?? 0) > 0 && (
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Quick-Assign Existing Coach (Optional)</label>
                <select
                  value=""
                  onChange={(e) => {
                    const selected = (data?.coaches ?? []).find((ch) => ch.id === e.target.value);
                    if (selected) {
                      setCoachName(selected.fullName);
                      setCoachEmail(selected.email);
                    }
                  }}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
                >
                  <option value="" className="bg-[#F9FAFB]">-- Pick Registered Coach / Staff --</option>
                  {(data?.coaches ?? []).map((ch) => (
                    <option key={ch.id} value={ch.id} className="bg-[#F9FAFB]">
                      {ch.fullName} ({ch.email})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Coach Name *</label>
                <input required placeholder="Coach full name" value={coachName} onChange={(e) => setCoachName(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Coach Email</label>
                <input type="email" placeholder="coach@chessknightclub.in" value={coachEmail} onChange={(e) => setCoachEmail(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Class Schedule</label>
                <input placeholder="e.g. Mon/Wed/Fri 6 PM" value={scheduleText} onChange={(e) => setScheduleText(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Batch Start Date</label>
                <input type="date" value={batchStartDate} onChange={(e) => setBatchStartDate(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Maximum Seats</label>
              <input type="number" min={1} placeholder="20" value={maxSeats} onChange={(e) => setMaxSeats(Number(e.target.value))} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
            </div>
            <button type="submit" disabled={creatingBatch} className="rounded-full bg-[#6D4AFF] px-5 py-2 font-bold text-[#101828] disabled:opacity-50">
              {creatingBatch ? 'Creating Batch...' : 'Create Batch'}
            </button>
          </form>

          <div className="space-y-2">
            {batches.map((b) => (
              <div key={b.id} className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-4 text-xs">
                <div className="flex items-center justify-between gap-2 font-semibold text-[#101828]">
                  <span>{b.name}</span>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full border border-[#EAECF0] px-2 py-0.5 text-[10px] uppercase">{b.live_status}</span>
                    <button
                      type="button"
                      onClick={() => void handleDeleteBatch(b.id, b.name)}
                      className="rounded-full border border-rose-200 bg-rose-50 p-1 text-rose-700 hover:bg-rose-50"
                      title="Delete batch"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <p className="mt-1 text-[#475467]">Coach: {b.coach_name} • {b.schedule_text}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ENROLLMENTS */}
      {subTab === 'enrollments' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <form onSubmit={handleEnroll} className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5 space-y-3 text-xs">
            <h4 className="font-display text-base font-bold text-[#101828]">Enroll Student in Batch</h4>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Batch *</label>
              <select required value={enrollBatchId} onChange={(e) => setEnrollBatchId(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2">
                <option value="" className="bg-[#F9FAFB]">Select Batch *</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id} className="bg-[#F9FAFB]">{b.name} ({b.coach_name})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Student Full Name *</label>
              <input required placeholder="e.g. Aarav Sharma" value={studentName} onChange={(e) => setStudentName(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Student Email *</label>
              <input required type="email" placeholder="student@example.com" value={studentEmail} onChange={(e) => setStudentEmail(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Phone / WhatsApp</label>
                <input placeholder="+91 98XXXXXXXX" value={studentPhone} onChange={(e) => setStudentPhone(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">CKC Player ID (Optional)</label>
                <input placeholder="CKC-2026-0001" value={studentCkcId} onChange={(e) => setStudentCkcId(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
              </div>
            </div>
            <button type="submit" className="rounded-full bg-[#6D4AFF] px-5 py-2 font-bold text-[#101828]">Enroll Student</button>
          </form>

          <div className="space-y-2">
            {enrollments.map((e) => (
              <div key={e.id} className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-4 text-xs flex justify-between">
                <div>
                  <p className="font-semibold text-[#101828]">{e.student_name}</p>
                  <p className="text-[#667085]">{e.student_email} • {e.ckc_player_id || 'No CKC ID'}</p>
                </div>
                <span className="rounded-full bg-[#F9FAFB] px-2.5 py-1 h-fit uppercase">{e.enrollment_status}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ATTENDANCE */}
      {subTab === 'attendance' && (
        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-[#101828]">Mark &amp; Export Attendance</p>
            <button type="button" onClick={exportAttendanceCsv} className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-3 py-1.5 font-semibold text-[#101828]">
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Select Batch</label>
              <select value={attBatchId} onChange={(e) => setAttBatchId(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2">
                {batches.map((b) => (
                  <option key={b.id} value={b.id} className="bg-[#F9FAFB]">{b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Session Date</label>
              <input type="date" value={attDate} onChange={(e) => setAttDate(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Session Topic</label>
              <input placeholder="e.g. Sicilian Defense Basics" value={attTopic} onChange={(e) => setAttTopic(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
            </div>
          </div>

          <div className="space-y-2">
            {enrollments
              .filter((e) => e.batch_id === attBatchId)
              .map((enr) => {
                const todayRec = attendance.find(
                  (a) => a.enrollment_id === enr.id && a.session_date === attDate
                );
                return (
                  <div key={enr.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F9FAFB] px-3 py-2">
                    <div>
                      <p className="font-semibold text-[#101828]">{enr.student_name}</p>
                      <p className="text-[#667085]">{enr.student_email} {todayRec ? `• Today: ${todayRec.status.toUpperCase()}` : ''}</p>
                    </div>
                    <div className="flex gap-1.5">
                      {(['present', 'late', 'absent', 'excused'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => void handleMarkAttendance(enr.id, st)}
                          className="rounded-full border border-[#EAECF0] bg-[#6D4AFF]/10 px-3 py-1 capitalize text-[#101828] hover:bg-white hover:text-[#101828]"
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* CURRICULUM BUILDER (Modules & Lessons) */}
      {subTab === 'curriculum' && (
        <div className="grid gap-4 lg:grid-cols-2 text-xs">
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void ckcService.adminApi
                  .createAcademyModule({ courseId: modCourseId, title: modTitle, sortOrder: modules.length + 1 })
                  .then(() => { setModTitle(''); onToast('Module added.'); return load(); })
                  .catch((err) => onError(err instanceof Error ? err.message : 'Failed.'));
              }}
              className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-4 space-y-2.5"
            >
              <h4 className="font-display text-sm font-bold text-[#101828]">1. Add Course Module</h4>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Course *</label>
                <select required value={modCourseId} onChange={(e) => setModCourseId(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2">
                  {courses.map((c) => <option key={c.id} value={c.id} className="bg-[#F9FAFB]">{c.title}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Module Title *</label>
                <input required placeholder="e.g. Module 1: Opening Principles" value={modTitle} onChange={(e) => setModTitle(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
              </div>
              <button type="submit" className="rounded-full bg-[#6D4AFF] px-4 py-1.5 font-bold text-[#101828]">Add Module</button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const mod = modules.find((m) => m.id === lesModuleId);
                if (!mod) { onError('Add/select a module first.'); return; }
                void ckcService.adminApi
                  .createAcademyLesson({
                    moduleId: mod.id,
                    courseId: mod.course_id,
                    title: lesTitle,
                    lessonType: lesType,
                    objective: lesObjective,
                    contentText: lesContent,
                    videoUrl: lesVideoUrl || undefined,
                  })
                  .then(() => { setLesTitle(''); setLesObjective(''); setLesContent(''); setLesVideoUrl(''); onToast('Lesson added.'); return load(); })
                  .catch((err) => onError(err instanceof Error ? err.message : 'Failed.'));
              }}
              className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-4 space-y-2.5"
            >
              <h4 className="font-display text-sm font-bold text-[#101828]">2. Add Lesson</h4>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Module *</label>
                <select required value={lesModuleId} onChange={(e) => setLesModuleId(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2">
                  <option value="" className="bg-[#F9FAFB]">Select Module *</option>
                  {modules.map((m) => <option key={m.id} value={m.id} className="bg-[#F9FAFB]">{m.title}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Lesson Title *</label>
                  <input required placeholder="e.g. Controlling the Center" value={lesTitle} onChange={(e) => setLesTitle(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Lesson Type</label>
                  <select value={lesType} onChange={(e) => setLesType(e.target.value as 'video' | 'live' | 'text' | 'interactive')} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2">
                    <option value="video" className="bg-[#F9FAFB]">Video</option>
                    <option value="live" className="bg-[#F9FAFB]">Live</option>
                    <option value="text" className="bg-[#F9FAFB]">Text / Notes</option>
                    <option value="interactive" className="bg-[#F9FAFB]">Interactive / PGN</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Learning Objective</label>
                <input placeholder="What the student will master" value={lesObjective} onChange={(e) => setLesObjective(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Video / Resource URL (Optional)</label>
                <input placeholder="https://..." value={lesVideoUrl} onChange={(e) => setLesVideoUrl(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Lesson Content / Notes</label>
                <textarea rows={2} placeholder="Lesson notes or PGN commentary..." value={lesContent} onChange={(e) => setLesContent(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
              </div>
              <button type="submit" className="rounded-full bg-[#6D4AFF] px-4 py-1.5 font-bold text-[#101828]">Add Lesson</button>
            </form>
          </div>

          <div className="space-y-2">
            {modules.map((m) => (
              <div key={m.id} className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-[#101828]">{m.title}</p>
                  <button
                    type="button"
                    onClick={() => void handleDeleteModule(m.id, m.title)}
                    className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[10px] font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3 w-3" /> Delete Module
                  </button>
                </div>
                {lessons.filter((l) => l.module_id === m.id).map((l) => (
                  <div key={l.id} className="flex items-center justify-between gap-2 rounded-lg bg-[#F9FAFB] px-3 py-1.5 text-[#475467]">
                    <span>{l.title} ({l.lesson_type})</span>
                    <div className="flex items-center gap-2">
                      <span>{l.duration_minutes}m</span>
                      <button
                        type="button"
                        onClick={() => void handleDeleteLesson(l.id, l.title)}
                        className="text-rose-700 hover:text-rose-700"
                        title="Delete lesson"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ASSIGNMENTS & GRADING */}
      {subTab === 'assignments' && (
        <div className="grid gap-4 lg:grid-cols-2 text-xs">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const bat = batches.find((b) => b.id === asgBatchId);
              if (!bat) { onError('Select a batch first.'); return; }
              void ckcService.adminApi
                .createAcademyAssignment({
                  batchId: bat.id,
                  courseId: bat.course_id,
                  title: asgTitle,
                  instructions: asgInstructions,
                  dueDate: asgDueDate || undefined,
                })
                .then(() => { setAsgTitle(''); setAsgInstructions(''); onToast('Assignment created.'); return load(); })
                .catch((err) => onError(err instanceof Error ? err.message : 'Failed.'));
            }}
            className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-4 space-y-2.5 h-fit"
          >
            <h4 className="font-display text-sm font-bold text-[#101828]">Create Homework / Assignment</h4>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Batch *</label>
              <select required value={asgBatchId} onChange={(e) => setAsgBatchId(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2">
                {batches.map((b) => <option key={b.id} value={b.id} className="bg-[#F9FAFB]">{b.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Assignment Title *</label>
              <input required placeholder="e.g. Endgame Rook & Pawn Study" value={asgTitle} onChange={(e) => setAsgTitle(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Submission Deadline</label>
              <input type="date" value={asgDueDate} onChange={(e) => setAsgDueDate(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Instructions / Puzzle / PGN *</label>
              <textarea rows={3} required placeholder="Enter homework instructions or PGN..." value={asgInstructions} onChange={(e) => setAsgInstructions(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
            </div>
            <button type="submit" className="rounded-full bg-[#6D4AFF] px-4 py-1.5 font-bold text-[#101828]">Assign Homework</button>
          </form>

          <div className="space-y-3">
            <h4 className="font-semibold text-[#101828]">Student Submissions ({submissions.length})</h4>
            {submissions.map((s) => (
              <div key={s.id} className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-4 space-y-2">
                <div className="flex justify-between">
                  <strong className="text-[#101828]">{s.student_name}</strong>
                  <span className="uppercase font-mono-id text-[10px]">{s.status}</span>
                </div>
                <p className="text-[#475467]">{s.submission_text}</p>
                {s.pgn_text && <p className="font-mono-id text-[11px] text-[#667085]">PGN: {s.pgn_text}</p>}
                <div className="flex gap-2 pt-1">
                  <input
                    type="number"
                    placeholder="Marks / 10"
                    value={gradeMarks[s.id] ?? s.marks_awarded ?? ''}
                    onChange={(e) => setGradeMarks({ ...gradeMarks, [s.id]: Number(e.target.value) })}
                    className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-24 rounded-lg px-2 py-1"
                  />
                  <input
                    placeholder="Coach feedback..."
                    value={gradeFeedback[s.id] ?? s.coach_feedback ?? ''}
                    onChange={(e) => setGradeFeedback({ ...gradeFeedback, [s.id]: e.target.value })}
                    className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-lg px-2 py-1"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void ckcService.adminApi
                        .gradeAcademySubmission(s.id, {
                          marksAwarded: gradeMarks[s.id] ?? 10,
                          coachFeedback: gradeFeedback[s.id] ?? 'Well done!',
                        })
                        .then(() => { onToast('Graded!'); return load(); });
                    }}
                    className="rounded-lg bg-[#6D4AFF] px-3 py-1 font-bold text-[#101828]"
                  >
                    Grade
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PHASE 2: PUZZLES, STUDY LIBRARY, COUPONS & ACADEMY CERTIFICATES */}
      {subTab === 'phase2' && (
        <div className="grid gap-4 lg:grid-cols-2 text-xs">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ckcService.adminApi
                .createAcademyPuzzle({ title: puzTitle, motif: puzMotif, fen: puzFen, solutionMove: puzMove, points: 10 })
                .then(() => { setPuzTitle(''); onToast('Puzzle added.'); return load(); })
                .catch((err) => onError(err instanceof Error ? err.message : 'Failed.'));
            }}
            className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-4 space-y-2.5"
          >
            <h4 className="font-display text-sm font-bold text-[#101828]">Add Tactical Puzzle</h4>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Puzzle Title *</label>
              <input required placeholder="e.g. Scholar's Mate" value={puzTitle} onChange={(e) => setPuzTitle(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Tactical Motif</label>
                <select value={puzMotif} onChange={(e) => setPuzMotif(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2">
                  <option value="fork" className="bg-[#F9FAFB]">Fork</option>
                  <option value="pin" className="bg-[#F9FAFB]">Pin</option>
                  <option value="skewer" className="bg-[#F9FAFB]">Skewer</option>
                  <option value="mate_in_1" className="bg-[#F9FAFB]">Mate in 1</option>
                  <option value="mate_in_2" className="bg-[#F9FAFB]">Mate in 2</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Solution Move (UCI) *</label>
                <input required placeholder="e.g. h5f7" value={puzMove} onChange={(e) => setPuzMove(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full font-mono-id rounded-xl px-3 py-2" />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475467]">FEN Position *</label>
              <input required placeholder="FEN Position" value={puzFen} onChange={(e) => setPuzFen(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none font-mono-id w-full rounded-xl px-3 py-2" />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="rounded-full bg-[#6D4AFF] px-4 py-1.5 font-bold text-[#101828]">Add Puzzle</button>
              <button
                type="button"
                onClick={() => {
                  void ckcService.adminApi
                    .importLichessDailyPuzzle()
                    .then((r) => {
                      onToast(`Imported Lichess Daily Puzzle: ${r.puzzle.title}`);
                      return load();
                    })
                    .catch((err) => onError(err instanceof Error ? err.message : 'Lichess import failed.'));
                }}
                className="rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-4 py-1.5 font-semibold text-[#101828] hover:bg-[#F2F4F7]"
              >
                Import Lichess Daily Puzzle
              </button>
            </div>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ckcService.adminApi
                .createAcademyLibraryItem({ title: libTitle, resourceType: libType, url: libUrl })
                .then(() => { setLibTitle(''); setLibUrl(''); onToast('Library resource added.'); return load(); })
                .catch((err) => onError(err instanceof Error ? err.message : 'Failed.'));
            }}
            className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-4 space-y-2.5"
          >
            <h4 className="font-display text-sm font-bold text-[#101828]">Add Study Library Resource</h4>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Resource Title *</label>
              <input required placeholder="e.g. Endgame Manual PDF" value={libTitle} onChange={(e) => setLibTitle(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Resource Type</label>
                <select value={libType} onChange={(e) => setLibType(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2">
                  <option value="pdf" className="bg-[#F9FAFB]">PDF Guide</option>
                  <option value="pgn" className="bg-[#F9FAFB]">PGN File</option>
                  <option value="video" className="bg-[#F9FAFB]">Video</option>
                  <option value="opening" className="bg-[#F9FAFB]">Opening Guide</option>
                  <option value="endgame" className="bg-[#F9FAFB]">Endgame</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Resource URL *</label>
                <input required placeholder="https://..." value={libUrl} onChange={(e) => setLibUrl(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="rounded-full bg-[#6D4AFF] px-4 py-1.5 font-bold text-[#101828]">Add Resource</button>
              <button
                type="button"
                onClick={() => {
                  const sid = window.prompt('Enter Lichess Study ID or URL (e.g. https://lichess.org/study/abcdefgh):');
                  if (!sid?.trim()) return;
                  const title = window.prompt('Title for Study Library:', 'Lichess Study') || undefined;
                  void ckcService.adminApi
                    .importLichessStudy({ studyId: sid.trim(), title })
                    .then(() => {
                      onToast('Imported Lichess Study into Study Library.');
                      return load();
                    })
                    .catch((err) => onError(err instanceof Error ? err.message : 'Study import failed.'));
                }}
                className="rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-4 py-1.5 font-semibold text-[#101828] hover:bg-[#F2F4F7]"
              >
                Import Lichess Study
              </button>
            </div>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ckcService.adminApi
                .createAcademyCoupon({ code: cpnCode, discountType: 'percent', discountValue: cpnVal, maxUses: 100 })
                .then(() => { setCpnCode(''); onToast('Coupon created.'); return load(); })
                .catch((err) => onError(err instanceof Error ? err.message : 'Failed.'));
            }}
            className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-4 space-y-2.5"
          >
            <h4 className="font-display text-sm font-bold text-[#101828]">Create Scholarship / Coupon</h4>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Coupon Code *</label>
                <input required placeholder="e.g. CKC20" value={cpnCode} onChange={(e) => setCpnCode(e.target.value)} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full font-mono-id uppercase rounded-xl px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Discount (%) *</label>
                <input type="number" min={1} max={100} placeholder="20" value={cpnVal} onChange={(e) => setCpnVal(Number(e.target.value))} className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2" />
              </div>
            </div>
            <button type="submit" className="rounded-full bg-[#6D4AFF] px-4 py-1.5 font-bold text-[#101828]">Create Coupon</button>
          </form>

          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-4 space-y-2">
            <h4 className="font-display text-sm font-bold text-[#101828]">Issue Academy Completion Certificate</h4>
            {enrollments.map((enr) => (
              <div key={enr.id} className="flex items-center justify-between rounded-lg bg-[#F9FAFB] px-3 py-2">
                <span>{enr.student_name} ({enr.student_email})</span>
                <button
                  type="button"
                  onClick={() => {
                    void ckcService.adminApi
                      .issueAcademyCertificate(enr.id)
                      .then((r) => { onToast(`Issued ${r.certificate.certificate_code}`); return load(); })
                      .catch((err) => onError(err instanceof Error ? err.message : 'Failed.'));
                  }}
                  className="rounded-full bg-[#6D4AFF] px-3 py-1 font-bold text-[#101828]"
                >
                  Issue Cert
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PHASE 3: ACADEMY ANALYTICS, FINANCIALS & SETTINGS */}
      {subTab === 'analytics' && (
        <div className="space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-4">
            {[
              { label: 'Active Students', val: data?.analytics?.activeStudents ?? 0 },
              { label: 'Academy Revenue', val: `₹${(data?.analytics?.academyRevenueInr ?? 0).toLocaleString('en-IN')}` },
              { label: 'Avg Attendance', val: `${data?.analytics?.avgAttendancePct ?? 0}%` },
              { label: 'Certificates Issued', val: data?.analytics?.certificatesIssued ?? 0 },
            ].map((k) => (
              <div key={k.label} className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-4">
                <p className="text-[#667085]">{k.label}</p>
                <p className="mt-1 font-display text-xl font-bold text-[#101828]">{k.val}</p>
              </div>
            ))}
          </div>
          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5 space-y-2 max-w-lg">
            <h4 className="font-display text-sm font-bold text-[#101828]">Academy Rules &amp; Certificate Criteria</h4>
            <p className="text-[#475467]">Minimum Attendance for Certificate: <strong>{data?.academySettings?.minAttendanceForCertPct ?? 75}%</strong></p>
            <p className="text-[#475467]">Minimum Quiz Score for Certificate: <strong>{data?.academySettings?.minQuizForCertPct ?? 60}%</strong></p>
            <p className="text-[#475467]">Student Self-Enrollment: <strong>{data?.academySettings?.allowSelfEnrollment !== false ? 'Enabled' : 'Disabled'}</strong></p>
          </div>
        </div>
      )}

      {/* WAITLIST */}
      {subTab === 'waitlist' && (
        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] overflow-x-auto rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#EAECF0] bg-[#F9FAFB] text-[11px] uppercase text-[#667085]">
              <tr>
                <th className="px-4 py-3">Applicant</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAECF0]">
              {waitlist.map((w) => (
                <tr key={w.id}>
                  <td className="px-4 py-3 font-semibold text-[#101828]">{w.full_name}</td>
                  <td className="px-4 py-3 text-[#475467]">{w.email} • {w.phone || '—'}</td>
                  <td className="px-4 py-3">
                    <select
                      value={w.status}
                      onChange={(e) => {
                        const next = e.target.value as AdminWaitlistRow['status'];
                        void ckcService.adminApi.updateWaitlistStatus(w.id, next).then(() => {
                          onToast('Waitlist status updated.');
                          return load();
                        });
                      }}
                      className="rounded border border-[#EAECF0] bg-[#F9FAFB] px-2 py-1 text-[#101828]"
                    >
                      <option value="waitlisted">waitlisted</option>
                      <option value="enrolled">enrolled</option>
                      <option value="cancelled">cancelled</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => {
                        setStudentName(w.full_name);
                        setStudentEmail(w.email);
                        setStudentPhone(w.phone || '');
                        setSubTab('enrollments');
                      }}
                      className="rounded-full bg-[#6D4AFF] px-3 py-1 font-bold text-[#101828]"
                    >
                      Enroll
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
