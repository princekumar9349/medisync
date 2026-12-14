'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertOctagon,
  ArrowLeft,
  Ban,
  Download,
  FileText,
  Printer,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { rxCancel, rxGet, rxHtml, rxShareToChat, rxStopMedicine } from '@/lib/rxApi';
import { downloadRxPdf, printRxDocument } from '@/lib/rxExport';
import type { DigitalRx, UserRole } from '@/types';
import { useToast } from '@/context/ToastContext';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { DashboardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

const STOP_REASONS = ['Side effect', 'Allergy', 'Recovered', 'Not working', 'Changing medicine'];

export function RxViewContent({
  rxId,
  role,
  backHref,
}: {
  rxId: string;
  role: UserRole;
  backHref: string;
}) {
  const router = useRouter();
  const { showToast, confirm } = useToast();

  const [rx, setRx] = useState<DigitalRx | null>(null);
  const [htmlPreview, setHtmlPreview] = useState<string>('');
  const [showOfficialPreview, setShowOfficialPreview] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Stop medicine modal
  const [stopIdx, setStopIdx] = useState<number | null>(null);
  const [stopReason, setStopReason] = useState('');

  // Cancel Rx modal
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  const fetchRx = useCallback(async () => {
    try {
      const data = await rxGet(rxId);
      setRx(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load prescription.');
    } finally {
      setLoading(false);
    }
  }, [rxId]);

  const load = useCallback(async () => {
    setLoading(true);
    await fetchRx();
  }, [fetchRx]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchRx());
  }, [fetchRx]);

  const handleTogglePreview = async () => {
    if (!showOfficialPreview && !htmlPreview && rx) {
      try {
        const html = await rxHtml(rx.id);
        setHtmlPreview(html);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to load official preview.', 'error');
        return;
      }
    }
    setShowOfficialPreview((v) => !v);
  };

  const handlePrint = async () => {
    if (!rx) return;
    setBusyAction('print');
    try {
      await printRxDocument(rx);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not open print view.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownload = async () => {
    if (!rx) return;
    setBusyAction('download');
    try {
      await downloadRxPdf(rx);
      showToast('Prescription PDF downloaded.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not download prescription.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleShareToChat = async () => {
    if (!rx) return;
    setBusyAction('share');
    try {
      await rxShareToChat(rx.id);
      showToast('Prescription shared to chat.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to share prescription.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleStopMedicine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rx || stopIdx === null) return;
    const reason = stopReason.trim();
    if (reason.length < 3) {
      showToast('Please enter a reason (at least 3 characters).', 'warning');
      return;
    }
    setBusyAction('stop');
    try {
      const updated = await rxStopMedicine(rx.id, stopIdx, reason);
      setRx(updated);
      setStopIdx(null);
      setStopReason('');
      showToast('Medicine stopped and patient notified.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to stop medicine.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelRx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rx) return;
    const reason = cancelReason.trim();
    if (reason.length < 3) {
      showToast('Please enter a cancellation reason (at least 3 characters).', 'warning');
      return;
    }
    const ok = await confirm({
      title: 'Cancel entire prescription?',
      message: 'The patient will see it as cancelled and linked doses will be removed. This cannot be undone.',
      confirmLabel: 'Cancel Prescription',
      tone: 'danger',
    });
    if (!ok) return;

    setBusyAction('cancel');
    try {
      await rxCancel(rx.id, reason);
      setCancelModalOpen(false);
      setCancelReason('');
      await load();
      showToast('Prescription cancelled.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to cancel prescription.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) return <DashboardSkeleton />;

  if (error || !rx) {
    return (
      <EmptyState
        icon={<FileText className="h-6 w-6" />}
        title="Prescription unavailable"
        description={error || 'The requested prescription could not be found.'}
        actionLabel="Go Back"
        onAction={() => router.push(backHref)}
      />
    );
  }

  const isDoctor = role === 'doctor';
  const isCaretaker = role === 'caretaker';
  const isActive = rx.status === 'active';

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => router.push(backHref)}
            icon={<ArrowLeft className="h-4 w-4" />}
          >
            Back
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-bold text-teal-700">{rx.rx_number}</span>
              <Badge tone={isActive ? 'emerald' : 'rose'}>
                {isActive ? 'Active Rx' : 'Cancelled'}
              </Badge>
            </div>
            <p className="text-xs text-slate-500">Issued on {rx.issued_on}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleTogglePreview} icon={<FileText className="h-4 w-4" />}>
            {showOfficialPreview ? 'Structured View' : 'Official Letterhead'}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={handlePrint}
            loading={busyAction === 'print'}
            icon={<Printer className="h-4 w-4" />}
          >
            Print
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleDownload}
            loading={busyAction === 'download'}
            icon={<Download className="h-4 w-4" />}
          >
            Download PDF
          </Button>
          {!isCaretaker && (
            <Button
              size="sm"
              onClick={handleShareToChat}
              loading={busyAction === 'share'}
              icon={<Send className="h-4 w-4" />}
            >
              Send in Chat
            </Button>
          )}
        </div>
      </div>

      {/* Cancelled Alert */}
      {!isActive && (
        <GlassCard variant="rose">
          <div className="flex items-start gap-3">
            <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <h3 className="text-sm font-bold text-rose-900">Prescription Cancelled</h3>
              <p className="mt-0.5 text-sm text-rose-800">
                Reason: {rx.cancel_reason || 'Cancelled by prescribing doctor.'}
              </p>
            </div>
          </div>
        </GlassCard>
      )}

      {showOfficialPreview && htmlPreview ? (
        <GlassCard padding="sm">
          <iframe
            title={`Prescription ${rx.rx_number}`}
            srcDoc={htmlPreview}
            sandbox=""
            className="h-[780px] w-full rounded-2xl border border-slate-200 bg-white"
          />
        </GlassCard>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left: Header + Diagnosis + Advice */}
          <div className="space-y-5">
            <GlassCard variant="blue">
              <p className="text-xs font-semibold text-sky-800">
                Prescriber & Clinic
              </p>
              <h3 className="mt-1.5 text-lg font-bold text-slate-800">
                {rx.template?.clinic_name || `Dr. ${rx.doctor?.name}`}
              </h3>
              <p className="text-sm font-medium text-slate-600">Dr. {rx.doctor?.name}</p>
              {rx.template?.qualification && (
                <p className="text-xs text-slate-500">{rx.template.qualification}</p>
              )}
              {rx.template?.registration_number && (
                <p className="mt-2 font-mono text-xs text-slate-600">
                  Reg. No: {rx.template.registration_number}
                </p>
              )}
              {rx.template?.clinic_address && (
                <p className="mt-2 text-xs text-slate-500">{rx.template.clinic_address}</p>
              )}
            </GlassCard>

            <GlassCard>
              <p className="text-xs font-semibold text-slate-500">Patient</p>
              <p className="mt-1 text-base font-bold text-slate-800">{rx.patient?.name}</p>
              <p className="text-xs text-slate-500">
                {[
                  rx.patient?.age ? `${rx.patient.age} yrs` : null,
                  rx.patient?.gender,
                  rx.patient?.patient_id,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>

              <div className="mt-4 border-t border-slate-200/60 pt-4">
                <p className="text-xs font-semibold text-slate-500">Diagnosis</p>
                <p className="mt-1 text-sm font-semibold text-slate-800">{rx.diagnosis}</p>
                {rx.complaints && (
                  <p className="mt-2 text-xs text-slate-600">
                    <span className="font-semibold">Complaints:</span> {rx.complaints}
                  </p>
                )}
                {rx.allergies && (
                  <p className="mt-1 text-xs font-medium text-rose-700">
                    <span className="font-semibold">Allergies:</span> {rx.allergies}
                  </p>
                )}
              </div>
            </GlassCard>

            {(rx.tests || rx.advice || rx.follow_up_date) && (
              <GlassCard variant="lavender">
                <p className="text-xs font-semibold text-violet-800">
                  Plan & Follow-up
                </p>
                {rx.tests && (
                  <div className="mt-2">
                    <p className="text-xs font-semibold text-slate-700">Tests Advised</p>
                    <p className="text-sm text-slate-600">{rx.tests}</p>
                  </div>
                )}
                {rx.advice && (
                  <div className="mt-3">
                    <p className="text-xs font-semibold text-slate-700">Clinical Advice</p>
                    <p className="text-sm text-slate-600">{rx.advice}</p>
                  </div>
                )}
                {rx.follow_up_date && (
                  <div className="mt-3">
                    <Badge tone="lavender">Follow-up: {rx.follow_up_date}</Badge>
                  </div>
                )}
              </GlassCard>
            )}

            {isDoctor && isActive && (
              <GlassCard variant="rose">
                <p className="text-sm font-bold text-rose-900">Danger Zone</p>
                <p className="mt-1 text-xs text-rose-700">
                  Cancelling removes scheduled pillbox doses and marks this prescription invalid.
                </p>
                <Button
                  variant="danger"
                  size="sm"
                  className="mt-3 w-full"
                  onClick={() => setCancelModalOpen(true)}
                  icon={<Ban className="h-4 w-4" />}
                >
                  Cancel Prescription
                </Button>
              </GlassCard>
            )}
          </div>

          {/* Right: Prescribed Medicines */}
          <div className="space-y-4 lg:col-span-2">
            <GlassCard>
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-800">
                  Prescribed Medicines ({rx.medicines?.length || 0})
                </h3>
              </div>

              <div className="space-y-3">
                {rx.medicines?.map((med, i) => {
                  const isStopped = Boolean(med.stopped_on);
                  const timings = [
                    med.morning ? 'Morning' : null,
                    med.afternoon ? 'Afternoon' : null,
                    med.night ? 'Night' : null,
                    med.sos ? 'SOS' : null,
                  ].filter(Boolean);

                  return (
                    <div
                      key={`${med.name}-${i}`}
                      className={`rounded-2xl border p-4 transition ${
                        isStopped
                          ? 'border-rose-200 bg-rose-50/70'
                          : 'border-slate-200/70 bg-card/75'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p
                            className={`text-base font-bold ${
                              isStopped ? 'text-rose-800 line-through' : 'text-slate-800'
                            }`}
                          >
                            {i + 1}. {med.name}{' '}
                            {med.dosage && (
                              <span className="font-semibold text-teal-700">{med.dosage}</span>
                            )}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {timings.map((t) => (
                              <Badge key={t} tone="mint">
                                {t}
                              </Badge>
                            ))}
                            <Badge tone="slate">{med.duration_days} days</Badge>
                          </div>
                          {med.instructions && (
                            <p className="mt-2 text-xs text-slate-600">{med.instructions}</p>
                          )}
                        </div>

                        {isDoctor && isActive && !isStopped && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setStopIdx(i);
                              setStopReason('');
                            }}
                            icon={<ShieldAlert className="h-3.5 w-3.5 text-rose-600" />}
                          >
                            Stop Medicine
                          </Button>
                        )}
                      </div>

                      {isStopped && (
                        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-100/80 px-3 py-2 text-xs font-medium text-rose-900">
                          Stopped on {med.stopped_on}: {med.stop_reason}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </GlassCard>
          </div>
        </div>
      )}

      {/* Stop Medicine Modal */}
      <Modal
        open={stopIdx !== null}
        onClose={() => setStopIdx(null)}
        title="Stop Medicine"
        subtitle={stopIdx !== null ? rx.medicines?.[stopIdx]?.name : ''}
      >
        <form onSubmit={handleStopMedicine} className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {STOP_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setStopReason(r)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  stopReason === r
                    ? 'border-rose-500 bg-rose-50 text-rose-800'
                    : 'border-slate-200 bg-card text-slate-600 hover:bg-slate-50'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <Input
            label="Reason *"
            placeholder="Describe why this medicine is being stopped"
            maxLength={300}
            value={stopReason}
            onChange={(e) => setStopReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setStopIdx(null)}>
              Cancel
            </Button>
            <Button variant="danger" type="submit" loading={busyAction === 'stop'}>
              Confirm Stop
            </Button>
          </div>
        </form>
      </Modal>

      {/* Cancel Prescription Modal */}
      <Modal
        open={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title="Cancel Prescription"
        subtitle={rx.rx_number}
      >
        <form onSubmit={handleCancelRx} className="space-y-4">
          <Input
            label="Cancellation Reason *"
            placeholder="e.g. Replaced by updated prescription"
            maxLength={300}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCancelModalOpen(false)}>
              Back
            </Button>
            <Button variant="danger" type="submit" loading={busyAction === 'cancel'}>
              Cancel Rx
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
