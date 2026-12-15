'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileImage,
  Loader2,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { apiSaveUserPrescription } from '@/lib/api';
import { runDeepAnalyze, runFullScan, validateScanFile } from '@/lib/scanService';
import { useToast } from '@/context/ToastContext';
import type { DeepScanResult, MedicineExtraction } from '@/types';
import { ScanImage } from '@/components/features/ScanImage';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

const OCR_STORAGE_KEY = 'medisync-web-ocr-storage';
const SLOTS = ['morning', 'afternoon', 'night'] as const;
const SLOT_LABEL = { morning: 'Morning', afternoon: 'Afternoon', night: 'Night' } as const;

/** 1-0-1, BD, TDS ... -> the times of day (empty when it is not a known pattern) */
function slotsFromShorthand(text: string): string[] {
  const s = text.trim().toUpperCase();
  if (s.includes('-')) {
    const p = s.split('-');
    if (p.length >= 3) return SLOTS.filter((_, i) => p[i] && p[i] !== '0');
    if (p.length === 2) return [p[0] !== '0' ? 'morning' : '', p[1] !== '0' ? 'night' : ''].filter(Boolean);
    return [];
  }
  if (['TID', 'TDS'].includes(s)) return [...SLOTS];
  if (['BID', 'BD'].includes(s)) return ['morning', 'night'];
  if (s === 'OD') return ['morning'];
  if (s === 'HS') return ['night'];
  return [];
}

const STAGES = [
  'Uploading prescription image…',
  'Reading handwriting & layout (OCR)…',
  'Extracting medicines & shorthand…',
  'Validating dosage & schedule…',
];

export default function ScanPrescriptionPage() {
  const router = useRouter();
  const { showToast, confirm } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cancelRef = useRef(false);

  const [mode, setMode] = useState<'ocr' | 'deep'>('ocr');
  const [files, setFiles] = useState<File[]>([]);

  const [step, setStep] = useState<'capture' | 'analyzing' | 'review'>('capture');
  const [stageIdx, setStageIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [overallConfidence, setOverallConfidence] = useState(0);
  const [medicines, setMedicines] = useState<MedicineExtraction[]>([]);
  const [imageIds, setImageIds] = useState<string[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [deepResult, setDeepResult] = useState<DeepScanResult | null>(null);
  const [saving, setSaving] = useState(false);

  // Restore last review session if present
  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        const raw = window.localStorage.getItem(OCR_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            medicines?: MedicineExtraction[];
            confidence?: number;
            imageIds?: string[];
          };
          if (parsed.medicines && parsed.medicines.length > 0) {
            setMedicines(parsed.medicines);
            setOverallConfidence(parsed.confidence || 0);
            setImageIds(parsed.imageIds || []);
            setStep('review');
          }
        }
      } catch {
        // ignore
      }
    });
  }, []);

  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);

  useEffect(() => {
    return () => previews.forEach((u) => URL.revokeObjectURL(u));
  }, [previews]);

  const addFiles = (incoming: FileList | File[]) => {
    setError(null);
    const list = Array.from(incoming);
    if (files.length + list.length > 5) {
      setError('You can upload up to 5 images at a time.');
      return;
    }
    for (const f of list) {
      const problem = validateScanFile(f);
      if (problem) {
        setError(problem);
        return;
      }
    }
    setFiles((prev) => [...prev, ...list]);
  };

  const handleAnalyze = async () => {
    if (files.length === 0) return;
    setError(null);
    cancelRef.current = false;
    setStep('analyzing');
    setStageIdx(0);

    try {
      if (mode === 'deep') {
        setStageIdx(1);
        const res = await runDeepAnalyze(files[0]);
        if (cancelRef.current) return;
        setDeepResult(res);
        setImageIds(res.image_ids || []);
        setConfirmed(false);
        // Same checking step as the normal scan: the AI's answer is a draft the patient confirms
        setMedicines(
          (res.medicines || []).map((m, i) => {
            const flagged = SLOTS.filter((s) => m[s]);
            const guessed = slotsFromShorthand(m.timing || m.frequency || '');
            return {
              id: `deep-${Date.now()}-${i}`,
              name: m.name || '',
              name_confidence: m.confidence ?? 1,
              shorthand: m.timing || m.frequency || '',
              shorthand_confidence: 1,
              duration: m.duration || '',
              duration_confidence: 1,
              instructions: m.instructions || '',
              meal_instruction: 'any_time',
              inferred_timing: flagged.length ? [...flagged] : guessed,
              dosage: m.dosage || '',
            };
          }),
        );
        setStep('review');
      } else {
        const res = await runFullScan(files, {
          onStageChange: (idx) => setStageIdx(idx),
          shouldCancel: () => cancelRef.current,
        });
        if (cancelRef.current) return;
        setMedicines(res.medicines);
        setOverallConfidence(res.confidence);
        setImageIds(res.imageIds);
        setConfirmed(false);
        setDeepResult(null);
        window.localStorage.setItem(
          OCR_STORAGE_KEY,
          JSON.stringify({ medicines: res.medicines, confidence: res.confidence, imageIds: res.imageIds }),
        );
        setStep('review');
      }
    } catch (err) {
      if (cancelRef.current) return;
      setError(err instanceof Error ? err.message : 'Scan failed. Please try a clearer image.');
      setStep('capture');
    }
  };

  const handleCancelScan = async () => {
    const ok = await confirm({
      title: 'Stop current analysis?',
      message: 'The prescription analysis will be discarded.',
      confirmLabel: 'Stop Analysis',
      tone: 'warning',
    });
    if (!ok) return;
    cancelRef.current = true;
    setStep('capture');
  };

  const handleReset = () => {
    window.localStorage.removeItem(OCR_STORAGE_KEY);
    setFiles([]);
    setMedicines([]);
    setDeepResult(null);
    setImageIds([]);
    setConfirmed(false);
    setOverallConfidence(0);
    setError(null);
    setStep('capture');
  };

  const handleSaveToPillbox = async () => {
    const medsToSave = medicines
      .filter((m) => m.name.trim())
      .map((m) => ({
        name: m.name.trim(),
        dosage: m.dosage || '',
        timing: m.shorthand,
        shorthand: m.shorthand,
        duration: m.duration,
        instructions: m.instructions,
        morning: m.inferred_timing?.includes('morning') || false,
        afternoon: m.inferred_timing?.includes('afternoon') || false,
        night: m.inferred_timing?.includes('night') || false,
      }));

    if (!medsToSave.length) {
      showToast('Add at least one medicine with a name.', 'warning');
      return;
    }
    const noTime = medsToSave.find((m) => !m.morning && !m.afternoon && !m.night);
    if (noTime) {
      showToast(`Choose when to take ${noTime.name} (morning, afternoon or night).`, 'warning');
      return;
    }
    if (!confirmed) {
      showToast('Please confirm that you checked the medicines against your prescription.', 'warning');
      return;
    }

    setSaving(true);
    try {
      await apiSaveUserPrescription({
        medicines: medsToSave as Array<Record<string, unknown>>,
        possible_condition:
          deepResult?.patient_summary?.probable_conditions?.[0] ||
          deepResult?.possible_condition ||
          'Scanned Prescription',
        doctor_advice: deepResult?.patient_summary?.medical_advice || deepResult?.doctor_advice || [],
        image_ids: imageIds,
        verified: true,
      });
      window.localStorage.removeItem(OCR_STORAGE_KEY);
      showToast('Prescription saved to your Pillbox!', 'success');
      router.push('/patient/pillbox');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save prescription.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateMed = (index: number, patch: Partial<MedicineExtraction>) => {
    setMedicines((prev) => prev.map((m, i) => (i === index ? { ...m, ...patch } : m)));
  };

  const removeMed = async (index: number) => {
    const med = medicines[index];
    const ok = await confirm({
      title: `Remove ${med?.name || 'medicine'}?`,
      message: 'Remove this medicine from the extracted list before saving.',
      confirmLabel: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    setMedicines((prev) => prev.filter((_, i) => i !== index));
  };

  const confPct = Math.round((overallConfidence || 0) * 100);

  return (
    <RequireRole allowedRoles={['patient']}>
      <AppShell
        title="Prescription Scanner"
        subtitle="Upload or photograph a prescription for AI extraction & safety checks"
        actions={
          step !== 'capture' ? (
            <Button variant="secondary" size="sm" onClick={handleReset} icon={<RotateCcw className="h-3.5 w-3.5" />}>
              New Scan
            </Button>
          ) : undefined
        }
      >
        {/* 3-Step Indicator */}
        <div className="mb-6 flex items-center justify-center gap-3">
          {(['capture', 'analyzing', 'review'] as const).map((s, idx) => {
            const labels = ['1. Upload', '2. Analyzing', '3. Review & Save'];
            const active = step === s;
            const passed =
              (step === 'analyzing' && idx === 0) || (step === 'review' && idx < 2);
            return (
              <div key={s} className="flex items-center gap-2">
                <span
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'bg-teal-600 text-white shadow-xs'
                      : passed
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'glass-surface-subtle text-slate-500'
                  }`}
                >
                  {labels[idx]}
                </span>
              </div>
            );
          })}
        </div>

        {step === 'capture' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <GlassCard variant="strong" className="space-y-5 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-800">Upload Prescription Image</h2>
                  <p className="text-xs text-slate-500">
                    Supports up to 5 JPG, PNG, or PDF files (max 10 MB each).
                  </p>
                </div>

                {/* Analysis Mode Switch */}
                <div className="flex rounded-2xl bg-slate-100/80 p-1">
                  <button
                    type="button"
                    onClick={() => setMode('ocr')}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      mode === 'ocr' ? 'bg-teal-600 text-white' : 'text-slate-600'
                    }`}
                  >
                    Smart OCR Review
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('deep')}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      mode === 'deep' ? 'bg-violet-600 text-white' : 'text-slate-600'
                    }`}
                  >
                    Deep AI Intelligence
                  </button>
                </div>
              </div>

              {error && (
                <div className="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-xs font-semibold text-rose-700">
                  <span>{error}</span>
                  {files.length > 0 && (
                    <button type="button" onClick={handleAnalyze} className="underline">
                      Retry
                    </button>
                  )}
                </div>
              )}

              {/* Dropzone */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-teal-300/80 bg-teal-50/35 px-6 py-12 text-center transition hover:bg-teal-50/60"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf"
                  multiple={mode === 'ocr'}
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) addFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-card text-teal-600 shadow-xs">
                  <UploadCloud className="h-7 w-7" />
                </div>
                <p className="text-sm font-bold text-slate-800">
                  Click to choose files or drag &amp; drop here
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {mode === 'ocr'
                    ? 'Multi-page OCR pipeline with editable medicine verification'
                    : 'Gemini Vision clinical summary, drug interactions & safety flags'}
                </p>
              </div>

              {previews.length > 0 && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {files.map((file, idx) => (
                      <div
                        key={`${file.name}-${idx}`}
                        className="glass-surface-subtle relative overflow-hidden rounded-2xl p-2"
                      >
                        {file.type === 'application/pdf' ? (
                          <div className="flex h-36 flex-col items-center justify-center gap-2 rounded-xl bg-slate-100 text-slate-600">
                            <FileImage className="h-7 w-7" />
                            <span className="max-w-full truncate px-2 text-xs font-medium">
                              {file.name}
                            </span>
                          </div>
                        ) : (
                          <img
                            src={previews[idx]}
                            alt={file.name}
                            className="h-36 w-full rounded-xl object-cover"
                          />
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFiles((p) => p.filter((_, i) => i !== idx));
                          }}
                          className="absolute top-3 right-3 rounded-full bg-rose-600/90 p-1.5 text-white shadow-sm hover:bg-rose-700"
                          aria-label="Remove image"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <Button
                    onClick={handleAnalyze}
                    size="lg"
                    variant={mode === 'deep' ? 'lavender' : 'primary'}
                    className="w-full"
                    icon={<Sparkles className="h-4 w-4" />}
                  >
                    {mode === 'deep' ? 'Run Deep AI Analysis' : 'Analyze Prescription with AI'}
                  </Button>
                </div>
              )}
            </GlassCard>

            {/* Tips Card */}
            <GlassCard variant="mint" className="space-y-4 lg:col-span-4">
              <div className="flex items-center gap-2">
                <Camera className="h-5 w-5 text-teal-700" />
                <h3 className="text-base font-bold text-slate-800">Tips for Best Accuracy</h3>
              </div>
              <ul className="space-y-2.5 text-sm text-slate-600">
                <li className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                  <span>Place the prescription flat under even lighting without glare.</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                  <span>Ensure medicine names, dosages, and 1-0-1 timings are in focus.</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                  <span>Blurry images are caught early so you can re-upload before review.</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                  <span>Always review and edit extracted medicines before saving to your Pillbox.</span>
                </li>
              </ul>
            </GlassCard>
          </div>
        )}

        {step === 'analyzing' && (
          <GlassCard variant="strong" padding="lg" className="mx-auto max-w-lg text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-50 text-teal-600">
              <Loader2 className="h-8 w-8 animate-spin" />
            </div>
            <h2 className="mt-4 text-xl font-bold text-slate-800">Analyzing Prescription</h2>
            <p className="mt-1 text-sm text-slate-500">{STAGES[stageIdx]}</p>

            <div className="mt-6 space-y-2 text-left">
              {STAGES.map((label, idx) => (
                <div
                  key={label}
                  className={`flex items-center gap-2.5 rounded-2xl px-3.5 py-2 text-xs font-semibold ${
                    idx <= stageIdx
                      ? 'bg-teal-50 text-teal-800'
                      : 'bg-slate-100/60 text-slate-400'
                  }`}
                >
                  <CheckCircle2
                    className={`h-4 w-4 ${idx < stageIdx ? 'text-emerald-600' : 'opacity-40'}`}
                  />
                  <span>{label}</span>
                </div>
              ))}
            </div>

            <Button variant="secondary" className="mt-6" onClick={handleCancelScan}>
              Cancel Analysis
            </Button>
          </GlassCard>
        )}

        {step === 'review' && deepResult && (
          <div className="mb-6 space-y-6">
            <GlassCard variant="mint">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <Badge tone="emerald">Deep Intelligence Complete</Badge>
                  <h2 className="mt-2 text-xl font-bold text-slate-800">
                    {deepResult.patient_summary?.probable_conditions?.join(', ') ||
                      deepResult.possible_condition ||
                      'Prescription Analysis'}
                  </h2>
                </div>
                {deepResult.confidence_score !== undefined && (
                  <Badge tone="lavender">
                    {Math.round(deepResult.confidence_score * 100)}% Confidence
                  </Badge>
                )}
              </div>
            </GlassCard>

            {(deepResult.patient_summary?.risk_flags?.length || deepResult.safety_flags?.length) ? (
              <GlassCard variant="rose">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                  <div>
                    <h3 className="text-sm font-bold text-rose-900">Safety &amp; Interaction Alerts</h3>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-rose-800">
                      {(deepResult.patient_summary?.risk_flags || deepResult.safety_flags || []).map(
                        (flag, i) => (
                          <li key={i}>{flag}</li>
                        ),
                      )}
                    </ul>
                  </div>
                </div>
              </GlassCard>
            ) : null}
          </div>
        )}

        {step === 'review' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Original Image */}
            {(imageIds.length > 0 || previews.length > 0) && (
              <GlassCard className="lg:col-span-5">
                <h3 className="mb-1 text-sm font-bold text-slate-700">Original Prescription</h3>
                {imageIds.length > 0 && (
                  <p className="mb-3 text-xs text-slate-500">
                    This photo is saved with the prescription, so you and your doctor can always compare.
                  </p>
                )}
                <div className="space-y-3">
                  {imageIds.length > 0 && imageIds.map((id) => <ScanImage key={id} id={id} className="max-h-[520px]" />)}
                  {imageIds.length === 0 && previews.map((src, i) => (
                    <img
                      key={i}
                      src={src}
                      alt={`Prescription ${i + 1}`}
                      className="max-h-[520px] w-full rounded-2xl border border-slate-200 object-contain bg-slate-950/5"
                    />
                  ))}
                </div>
              </GlassCard>
            )}

            {/* Right Extracted Medicines */}
            <div className={`space-y-4 ${imageIds.length > 0 || previews.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
              <GlassCard>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-800">
                      Review Extracted Medicines ({medicines.length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Verify names, shorthand timings, and instructions before saving.
                    </p>
                  </div>
                  {overallConfidence > 0 && (
                    <Badge tone={confPct >= 80 ? 'emerald' : confPct >= 50 ? 'amber' : 'rose'}>
                      OCR Confidence: {confPct}%
                    </Badge>
                  )}
                </div>

                {overallConfidence > 0 && overallConfidence < 0.65 && (
                  <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs font-semibold text-amber-900">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      Low confidence scan — please double-check each medicine name and dosage carefully.
                    </span>
                  </div>
                )}

                <div className="mt-5 space-y-3">
                  {medicines.map((med, idx) => (
                    <div
                      key={med.id || idx}
                      className={`glass-surface-subtle space-y-3 rounded-2xl p-4 ${
                        med.name_confidence < 0.6 ? 'border-amber-300' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-teal-700">#{idx + 1}</span>
                          {med.name_confidence > 0 && (
                            <Badge tone={med.name_confidence >= 0.8 ? 'emerald' : 'amber'}>
                              {Math.round(med.name_confidence * 100)}% match
                            </Badge>
                          )}
                          {med.inferred_timing?.map((t) => (
                            <Badge key={t} tone="blue">
                              {t}
                            </Badge>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeMed(idx)}
                          className="rounded-xl p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          aria-label="Remove medicine"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <Input
                          label="Name"
                          value={med.name}
                          onChange={(e) => updateMed(idx, { name: e.target.value })}
                        />
                        <Input
                          label="Dose (e.g. 500 mg)"
                          value={med.dosage || ''}
                          onChange={(e) => updateMed(idx, { dosage: e.target.value })}
                        />
                        <Input
                          label="Timing / Shorthand (e.g. 1-0-1)"
                          value={med.shorthand}
                          onChange={(e) => {
                            const slots = slotsFromShorthand(e.target.value);
                            updateMed(idx, {
                              shorthand: e.target.value,
                              ...(slots.length ? { inferred_timing: slots } : {}),
                            });
                          }}
                        />
                        <Input
                          label="Duration"
                          value={med.duration}
                          onChange={(e) => updateMed(idx, { duration: e.target.value })}
                        />
                      </div>

                      <div>
                        <p className="mb-1.5 text-xs font-semibold text-slate-600">Take it in the</p>
                        <div className="flex flex-wrap gap-2">
                          {SLOTS.map((slot) => {
                            const on = med.inferred_timing?.includes(slot);
                            return (
                              <button
                                key={slot}
                                type="button"
                                aria-pressed={on}
                                onClick={() =>
                                  updateMed(idx, {
                                    inferred_timing: on
                                      ? (med.inferred_timing || []).filter((s) => s !== slot)
                                      : [...(med.inferred_timing || []), slot],
                                  })
                                }
                                className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                                  on
                                    ? 'border-teal-600 bg-teal-600 text-white'
                                    : 'border-slate-300 bg-card text-slate-600 hover:border-teal-400'
                                }`}
                              >
                                {SLOT_LABEL[slot]}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <Input
                        label="Instructions"
                        value={med.instructions}
                        onChange={(e) => updateMed(idx, { instructions: e.target.value })}
                      />
                    </div>
                  ))}
                </div>

                <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl border border-teal-200 bg-teal-50/60 px-4 py-3 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-teal-600"
                  />
                  <span>
                    <span className="inline-flex items-center gap-1 font-bold text-teal-800">
                      <ShieldCheck className="h-4 w-4" /> I checked this against my prescription.
                    </span>{' '}
                    The AI can make mistakes, so please compare each name, dose and timing with the photo.
                  </span>
                </label>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-4">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Plus className="h-4 w-4" />}
                    onClick={() =>
                      setMedicines((prev) => [
                        ...prev,
                        {
                          id: String(Date.now()),
                          name: '',
                          name_confidence: 1,
                          shorthand: '1-0-1',
                          shorthand_confidence: 1,
                          duration: '5 days',
                          duration_confidence: 1,
                          instructions: 'After food',
                          meal_instruction: 'after_food',
                          inferred_timing: ['morning', 'night'],
                        },
                      ])
                    }
                  >
                    Add Medicine Manually
                  </Button>

                  <div className="flex items-center gap-2">
                    <Button variant="secondary" onClick={handleReset}>
                      Discard
                    </Button>
                    <Button loading={saving} disabled={!confirmed} onClick={handleSaveToPillbox}>
                      Save to Pillbox
                    </Button>
                  </div>
                </div>
              </GlassCard>
            </div>
          </div>
        )}
      </AppShell>
    </RequireRole>
  );
}
