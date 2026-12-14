'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, Eraser, PenTool, Trash2, Upload } from 'lucide-react';
import {
  rxDeleteSignature,
  rxGetSignature,
  rxGetTemplate,
  rxSaveSignature,
  rxSaveTemplate,
} from '@/lib/rxApi';
import { useToast } from '@/context/ToastContext';
import type { RxTemplate } from '@/types';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Input';

const ACCENT_SWATCHES = ['#7889B9', '#528265', '#6E65A8', '#99764A', '#9C4A55', '#293248'];

export default function RxTemplatePage() {
  const router = useRouter();
  const { showToast, confirm } = useToast();

  const [form, setForm] = useState<RxTemplate>({
    clinic_name: '',
    clinic_address: '',
    clinic_phone: '',
    qualification: '',
    registration_number: '',
    header_note: '',
    footer_note: '',
    accent_color: '#7889B9',
    paper_size: 'A4',
    show_vitals: true,
  });
  const [signature, setSignature] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingTpl, setSavingTpl] = useState(false);
  const [savingSig, setSavingSig] = useState(false);

  // Canvas drawing pad for web digital signature
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasDrawn, setHasDrawn] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    Promise.allSettled([rxGetTemplate(), rxGetSignature()]).then(([tplRes, sigRes]) => {
      if (tplRes.status === 'fulfilled' && tplRes.value) {
        setForm((prev) => ({ ...prev, ...tplRes.value }));
      }
      if (sigRes.status === 'fulfilled') {
        setSignature(sigRes.value.image || null);
      }
      setLoading(false);
    });
  }, []);

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.registration_number.trim()) {
      showToast('Medical registration number is required before issuing prescriptions.', 'warning');
      return;
    }
    setSavingTpl(true);
    try {
      const updated = await rxSaveTemplate(form);
      setForm(updated);
      showToast('Prescription letterhead saved!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save template.', 'error');
    } finally {
      setSavingTpl(false);
    }
  };

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.strokeStyle = '#293248';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    drawingRef.current = true;
    setHasDrawn(true);
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const endDraw = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const saveDrawnSignature = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasDrawn) {
      showToast('Draw your signature on the pad first.', 'warning');
      return;
    }
    const dataUrl = canvas.toDataURL('image/png');
    setSavingSig(true);
    try {
      const res = await rxSaveSignature(dataUrl);
      setSignature(res.image || dataUrl);
      clearCanvas();
      showToast('Digital signature saved!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save signature.', 'error');
    } finally {
      setSavingSig(false);
    }
  };

  const handleUploadSig = async (file: File) => {
    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      showToast('Upload a PNG or JPEG signature image.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const result = String(reader.result || '');
      if (!result) return;
      setSavingSig(true);
      try {
        const res = await rxSaveSignature(result);
        setSignature(res.image || result);
        showToast('Signature image uploaded!', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Signature upload failed.', 'error');
      } finally {
        setSavingSig(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteSig = async () => {
    const ok = await confirm({
      title: 'Remove digital signature?',
      message: 'Already-issued prescriptions keep their saved signature snapshot.',
      confirmLabel: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    setSavingSig(true);
    try {
      await rxDeleteSignature();
      setSignature(null);
      showToast('Signature removed.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove signature.', 'error');
    } finally {
      setSavingSig(false);
    }
  };

  return (
    <RequireRole allowedRoles={['doctor']}>
      <AppShell
        title="Prescription Format & Digital Signature"
        subtitle="Configure your clinic letterhead and sign digital prescriptions"
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => router.push('/doctor/prescribe')}
            icon={<ArrowLeft className="h-4 w-4" />}
          >
            Rx Hub
          </Button>
        }
      >
        {loading ? (
          <GlassCard>Loading format…</GlassCard>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Letterhead Form */}
            <GlassCard className="lg:col-span-7">
              <form onSubmit={handleSaveTemplate} className="space-y-4">
                <h2 className="text-base font-bold text-slate-800">Clinic Letterhead</h2>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="Clinic / Hospital Name"
                    placeholder="e.g. City Care Clinic"
                    value={form.clinic_name}
                    onChange={(e) => setForm({ ...form, clinic_name: e.target.value })}
                  />
                  <Input
                    label="Medical Registration Number *"
                    placeholder="e.g. MCI-12345"
                    value={form.registration_number}
                    onChange={(e) => setForm({ ...form, registration_number: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="Qualification"
                    placeholder="e.g. MBBS, MD (Internal Medicine)"
                    value={form.qualification}
                    onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                  />
                  <Input
                    label="Clinic Phone"
                    placeholder="+91 98XXXXXXXX"
                    value={form.clinic_phone}
                    onChange={(e) => setForm({ ...form, clinic_phone: e.target.value })}
                  />
                </div>

                <Input
                  label="Clinic Address"
                  placeholder="Street, City, PIN"
                  value={form.clinic_address}
                  onChange={(e) => setForm({ ...form, clinic_address: e.target.value })}
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Textarea
                    label="Header Note"
                    rows={2}
                    placeholder="Timings or specialty note"
                    value={form.header_note}
                    onChange={(e) => setForm({ ...form, header_note: e.target.value })}
                  />
                  <Textarea
                    label="Footer Note"
                    rows={2}
                    placeholder="e.g. Valid for 15 days"
                    value={form.footer_note}
                    onChange={(e) => setForm({ ...form, footer_note: e.target.value })}
                  />
                </div>

                {/* Style */}
                <div className="glass-surface-subtle space-y-4 rounded-2xl p-4">
                  <div>
                    <span className="mb-2 block text-xs font-semibold text-slate-700">
                      Letterhead Accent Color
                    </span>
                    <div className="flex flex-wrap gap-2.5">
                      {ACCENT_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setForm({ ...form, accent_color: hex })}
                          className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white shadow-sm transition hover:scale-105"
                          style={{ backgroundColor: hex }}
                          aria-label={`Select color ${hex}`}
                        >
                          {form.accent_color === hex && <Check className="h-4 w-4 text-white" />}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <span className="mb-1.5 block text-xs font-semibold text-slate-700">
                        Paper Size
                      </span>
                      <div className="flex gap-2">
                        {(['A4', 'A5'] as const).map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => setForm({ ...form, paper_size: sz })}
                            className={`rounded-xl px-4 py-1.5 text-xs font-bold ${
                              form.paper_size === sz
                                ? 'bg-sky-700 text-white'
                                : 'bg-white text-slate-600'
                            }`}
                          >
                            {sz} Paper
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={form.show_vitals}
                        onChange={(e) => setForm({ ...form, show_vitals: e.target.checked })}
                        className="h-4 w-4 accent-sky-700"
                      />
                      Print Vitals Section
                    </label>
                  </div>
                </div>

                <Button type="submit" variant="blue" size="lg" loading={savingTpl} className="w-full">
                  Save Prescription Format
                </Button>
              </form>
            </GlassCard>

            {/* Digital Signature Card */}
            <GlassCard variant="lavender" className="space-y-4 lg:col-span-5">
              <div className="flex items-center gap-2">
                <PenTool className="h-5 w-5 text-violet-700" />
                <h2 className="text-base font-bold text-slate-800">Digital Signature</h2>
              </div>

              {signature ? (
                <div className="space-y-3 rounded-2xl border border-violet-200 bg-white p-4 text-center">
                  <p className="text-xs font-semibold text-slate-500">Current Saved Signature</p>
                  <img
                    src={signature}
                    alt="Saved signature"
                    className="mx-auto max-h-32 object-contain"
                  />
                  <Button
                    variant="danger"
                    size="sm"
                    loading={savingSig}
                    onClick={handleDeleteSig}
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                  >
                    Remove Signature
                  </Button>
                </div>
              ) : (
                <p className="text-xs text-slate-600">
                  Draw your signature below or upload a clean PNG/JPEG signature image.
                </p>
              )}

              {/* Interactive Canvas Pad */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-slate-700">
                  Draw Signature Pad
                </span>
                <canvas
                  ref={canvasRef}
                  width={420}
                  height={160}
                  onPointerDown={startDraw}
                  onPointerMove={moveDraw}
                  onPointerUp={endDraw}
                  onPointerLeave={endDraw}
                  className="w-full touch-none rounded-2xl border border-slate-300 bg-white cursor-crosshair"
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={clearCanvas}
                    icon={<Eraser className="h-3.5 w-3.5" />}
                  >
                    Clear Pad
                  </Button>
                  <Button
                    variant="lavender"
                    size="sm"
                    loading={savingSig}
                    onClick={saveDrawnSignature}
                  >
                    Save Drawn Signature
                  </Button>
                </div>
              </div>

              <div className="border-t border-violet-200/70 pt-3">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadSig(f);
                    e.target.value = '';
                  }}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full"
                  loading={savingSig}
                  onClick={() => fileRef.current?.click()}
                  icon={<Upload className="h-4 w-4" />}
                >
                  Upload PNG / JPEG Signature Image
                </Button>
              </div>
            </GlassCard>
          </div>
        )}
      </AppShell>
    </RequireRole>
  );
}
