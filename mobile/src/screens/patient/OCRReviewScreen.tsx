/**
 * OCRReviewScreen.tsx — Review + Save extracted prescription medicines
 *
 * ARCHITECTURE:
 *   - Reads extracted medicines from ocrStore (populated by ScanScreen after OCR)
 *   - Displays each medicine with editable confidence warnings
 *   - Save button: shows loading → calls backend → navigates to Pillbox → shows success toast
 *
 * ERROR HANDLING:
 *   - All err rendered as err?.message strings (never [object Object])
 *   - Retry dialog on save failure
 *
 * SAVE FLOW:
 *   1. Validate medicines list not empty
 *   2. Show loading spinner, disable button
 *   3. POST to /user-prescriptions (or verify save endpoint)
 *   4. On success → clearJob() → navigate to Pillbox → show toast
 *   5. On failure → show retry alert
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
  Animated,
  StyleSheet,
  Platform,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useOCRStore } from '../../store/ocrStore';
import { apiGet, apiPost } from '../../services/api';
import { normalizeError } from '../../services/scanService';
import { useToast } from '../../components/Toast';
import { COLORS, FONTS, SPACING, RADIUS } from '../../theme';
import { bd, bg, fg } from '../../palette';
import { Text } from '../../components/Text';
import ScanImage from '../../components/ScanImage';

const SLOTS = ['morning', 'afternoon', 'night'];
const SLOT_LABEL = { morning: 'Morning', afternoon: 'Afternoon', night: 'Night' } as Record<string, string>;

// 1-0-1, BD, TDS ... -> times of day (empty when it is not a known pattern)
function slotsFromShorthand(text: string): string[] {
  const s = (text || '').trim().toUpperCase();
  if (s.includes('-')) {
    const p = s.split('-');
    if (p.length >= 3) return SLOTS.filter((_, i) => p[i] && p[i] !== '0');
    if (p.length === 2) return [p[0] !== '0' ? 'morning' : '', p[1] !== '0' ? 'night' : ''].filter(Boolean);
    return [];
  }
  if (s === 'TID' || s === 'TDS') return [...SLOTS];
  if (s === 'BID' || s === 'BD') return ['morning', 'night'];
  if (s === 'OD') return ['morning'];
  if (s === 'HS') return ['night'];
  return [];
}

// ─── Animated fade-in card ────────────────────────────────────────────────────
function FadeCard({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const opacity    = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(18)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity,    { toValue: 1, duration: 320, delay, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 320, delay, useNativeDriver: true }),
    ]).start();
  }, []);

  return (
    <Animated.View style={{ opacity, transform: [{ translateY }] }}>
      {children}
    </Animated.View>
  );
}

// ─── Medicine Review Card (every field can be corrected) ─────────────────────
function Field({ label, value, onChangeText, placeholder, flex = 1 }: {
  label: string; value: string; onChangeText: (v: string) => void; placeholder?: string; flex?: number;
}) {
  return (
    <View style={{ flex, minWidth: 120 }}>
      <Text style={sty.fieldLabel}>{label}</Text>
      <TextInput
        style={sty.fieldInput}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={COLORS.slate400}
        accessibilityLabel={label}
      />
    </View>
  );
}

function MedicineCard({
  medicine,
  index,
  onRemove,
  onChange,
}: {
  medicine: any;
  index: number;
  onRemove: (i: number) => void;
  onChange: (i: number, patch: any) => void;
}) {
  const timing    = Array.isArray(medicine.inferred_timing) ? medicine.inferred_timing : [];
  const confidence = typeof medicine.name_confidence === 'number' ? medicine.name_confidence : 1;
  const isLowConf  = confidence < 0.6;

  const badgeBg  = confidence >= 0.8 ? COLORS.emerald50  : confidence >= 0.5 ? COLORS.amber50  : COLORS.red50;
  const badgeFg  = confidence >= 0.8 ? COLORS.emerald700 : confidence >= 0.5 ? COLORS.amber700 : COLORS.red700;

  function toggleSlot(slot: string) {
    onChange(index, {
      inferred_timing: timing.includes(slot) ? timing.filter((s: string) => s !== slot) : [...timing, slot],
    });
  }

  return (
    <FadeCard delay={index * 55}>
      <View style={sty.medCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={sty.medIcon}>
              <Ionicons name="medkit" size={18} color={COLORS.brand600} />
            </View>
            <Text style={sty.medMeta}>Medicine {index + 1}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={[sty.confBadge, { backgroundColor: badgeBg }]}>
              <Text style={[sty.confText, { color: badgeFg }]}>
                {confidence > 0 ? `${Math.round(confidence * 100)}%` : '?'}
              </Text>
            </View>
            <TouchableOpacity onPress={() => onRemove(index)} style={sty.removeBtn} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }} accessibilityLabel="Remove medicine">
              <Ionicons name="trash-outline" size={16} color={COLORS.red500} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={sty.fieldRow}>
          <Field label="Name" value={medicine.name || ''} onChangeText={(v) => onChange(index, { name: v })} flex={2} />
          <Field label="Dose (e.g. 500 mg)" value={medicine.dosage || ''} onChangeText={(v) => onChange(index, { dosage: v })} />
        </View>
        <View style={sty.fieldRow}>
          <Field
            label="Timing (e.g. 1-0-1)"
            value={medicine.shorthand || ''}
            onChangeText={(v) => {
              const slots = slotsFromShorthand(v);
              onChange(index, { shorthand: v, ...(slots.length ? { inferred_timing: slots } : {}) });
            }}
          />
          <Field label="Duration" value={medicine.duration || ''} onChangeText={(v) => onChange(index, { duration: v })} />
        </View>

        <Text style={sty.fieldLabel}>Take it in the</Text>
        <View style={sty.timingRow}>
          {SLOTS.map((slot) => {
            const on = timing.includes(slot);
            return (
              <TouchableOpacity
                key={slot}
                onPress={() => toggleSlot(slot)}
                style={[sty.slotChip, on && sty.slotChipOn]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
              >
                <Text style={[sty.slotChipText, on && sty.slotChipTextOn]}>{SLOT_LABEL[slot]}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={{ marginTop: 10 }}>
          <Field label="Instructions" value={medicine.instructions || ''} onChangeText={(v) => onChange(index, { instructions: v })} />
        </View>

        {/* Low confidence warning */}
        {isLowConf && (
          <View style={sty.warnRow}>
            <Ionicons name="warning-outline" size={13} color={COLORS.amber600} />
            <Text style={sty.warnText}>Low confidence — please verify this medicine name before saving</Text>
          </View>
        )}
      </View>
    </FadeCard>
  );
}

// ─── Confidence bar ───────────────────────────────────────────────────────────
function ConfidenceBar({ value }: { value: number }) {
  const pct    = Math.round(value * 100);
  const color  = value >= 0.8 ? COLORS.emerald500 : value >= 0.5 ? COLORS.amber500 : COLORS.red500;
  const label  = value >= 0.8 ? 'High accuracy' : value >= 0.5 ? 'Medium accuracy — review carefully' : 'Low accuracy — please verify all medicines';

  return (
    <View style={sty.confBar}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
        <Text style={sty.confBarLabel}>OCR Confidence</Text>
        <Text style={[sty.confBarPct, { color }]}>{pct}%</Text>
      </View>
      <View style={sty.confBarTrack}>
        <View style={[sty.confBarFill, { width: `${pct}%`, backgroundColor: color }]} />
      </View>
      <Text style={[sty.confBarHint, { color }]}>{label}</Text>
    </View>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────
export default function OCRReviewScreen() {
  const navigation = useNavigation<any>();
  const toast      = useToast();

  const {
    imageUris, status, error: storeError,
    overallConfidence, medicines, imageIds,
    deleteMedicine, updateMedicine, clearJob,
  } = useOCRStore();

  const [showOriginal, setShowOriginal] = useState(false);
  const [isSaving,     setIsSaving]     = useState(false);
  const [confirmed,    setConfirmed]    = useState(false);

  // ─── Cancel & discard ───────────────────────────────────────────────────
  function handleCancel() {
    Alert.alert(
      'Discard Scan?',
      'The extracted medicines will be lost.',
      [
        { text: 'Keep Reviewing', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => { clearJob(); navigation.goBack(); },
        },
      ]
    );
  }

  // ─── Remove medicine ────────────────────────────────────────────────────
  function confirmRemove(index: number) {
    Alert.alert(
      'Remove Medicine',
      `Remove "${medicines[index]?.name || 'this medicine'}" from the list?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => deleteMedicine(index) },
      ]
    );
  }

  // ─── Save to backend ────────────────────────────────────────────────────
  async function handleSave() {
    const checked = medicines.filter((m) => (m.name || '').trim());
    if (checked.length === 0) {
      Alert.alert('No Medicines', 'Add at least one medicine with a name, or scan again.');
      return;
    }
    const noTime = checked.find((m) => !(m.inferred_timing || []).length);
    if (noTime) {
      Alert.alert('When to take it?', `Choose morning, afternoon or night for ${noTime.name}.`);
      return;
    }
    if (!confirmed) {
      Alert.alert('Please confirm', 'Tick the box to confirm you checked the medicines against your prescription.');
      return;
    }

    setIsSaving(true);
    try {
      // The patient has corrected and confirmed the list: this is what gets saved
      await apiPost('/user-prescriptions', {
        medicines: checked.map((m) => ({
          name: m.name.trim(),
          dosage: m.dosage || '',
          timing: m.shorthand,
          shorthand: m.shorthand,
          duration: m.duration,
          instructions: m.instructions,
          morning: (m.inferred_timing || []).includes('morning'),
          afternoon: (m.inferred_timing || []).includes('afternoon'),
          night: (m.inferred_timing || []).includes('night'),
        })),
        image_ids: imageIds,
        verified: true,
      });

      toast?.showToast(
        `${checked.length} medicine${checked.length > 1 ? 's' : ''} saved to your Pillbox! 💊`,
        'success'
      );

      clearJob();
      navigation.navigate('PatientTabs', { screen: 'Pillbox' });

    } catch (err: any) {
      const msg = normalizeError(err);
      console.error('[OCRReview] Save error:', msg);
      Alert.alert('Could not save', msg, [
        { text: 'Retry', onPress: handleSave },
        { text: 'Cancel', style: 'cancel' },
      ]);
    } finally {
      setIsSaving(false);
    }
  }

  // ══════════════════════════════════════════════════════════════════════════
  // RENDER: PENDING state
  // ══════════════════════════════════════════════════════════════════════════
  if (status === 'PENDING') {
    return (
      <SafeAreaView style={sty.centeredScreen}>
        <View style={sty.loadingCircle}>
          <ActivityIndicator size="large" color={COLORS.brand500} />
        </View>
        <Text style={sty.loadingTitle}>Analyzing prescription…</Text>
        <Text style={sty.loadingDesc}>This usually takes 5–15 seconds</Text>
      </SafeAreaView>
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // RENDER: FAILED state
  // ══════════════════════════════════════════════════════════════════════════
  if (status === 'FAILED') {
    const errMsg = storeError || 'Could not analyze the prescription image.';
    return (
      <SafeAreaView style={sty.centeredScreen}>
        <View style={[sty.loadingCircle, { backgroundColor: COLORS.red50 }]}>
          <Ionicons name="warning" size={40} color={COLORS.red500} />
        </View>
        <Text style={sty.failTitle}>Analysis Failed</Text>
        <Text style={sty.failDesc}>{errMsg}</Text>
        <TouchableOpacity
          style={sty.retryBtn}
          onPress={() => { clearJob(); navigation.goBack(); }}
        >
          <Ionicons name="camera-outline" size={18} color={fg('#fff')} />
          <Text style={sty.retryBtnText}>Try Again</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // RENDER: COMPLETED — Review & Save
  // ══════════════════════════════════════════════════════════════════════════
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: bg('#F7F9FC') }}>
      {/* ── Header ───────────────────────────────────────────────────────── */}
      <View style={sty.header}>
        <TouchableOpacity
          onPress={handleCancel}
          style={sty.headerBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel="Discard scan"
        >
          <Ionicons name="close" size={28} color={COLORS.slate700} />
        </TouchableOpacity>

        <View style={{ alignItems: 'center' }}>
          <Text style={sty.headerTitle}>Review Medicines</Text>
          <Text style={sty.headerSubtitle}>{medicines.length} extracted</Text>
        </View>

        <TouchableOpacity
          onPress={() => setShowOriginal(v => !v)}
          style={sty.headerBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={showOriginal ? 'Back to extraction' : 'View original image'}
        >
          <Ionicons
            name={showOriginal ? 'list' : 'image-outline'}
            size={24}
            color={COLORS.brand600}
          />
        </TouchableOpacity>
      </View>

      {/* ── Original image view ───────────────────────────────────────────── */}
      {showOriginal ? (
        <View style={{ flex: 1, backgroundColor: bg('#000') }}>
          {imageIds.length > 0 ? (
            <ScrollView contentContainerStyle={{ padding: 12, gap: 12 }}>
              {imageIds.map((id) => <ScanImage key={id} id={id} style={{ height: 460 }} />)}
            </ScrollView>
          ) : imageUris[0] ? (
            <Image source={{ uri: imageUris[0] }} style={{ flex: 1 }} resizeMode="contain" />
          ) : (
            <View style={sty.centeredScreen}>
              <Text style={{ color: fg('#fff') }}>No image available</Text>
            </View>
          )}
          <View style={sty.backToListWrap}>
            <TouchableOpacity style={sty.backToListBtn} onPress={() => setShowOriginal(false)}>
              <Ionicons name="list" size={18} color={COLORS.slate800} />
              <Text style={sty.backToListText}>Back to Extraction</Text>
            </TouchableOpacity>
          </View>
        </View>

      ) : (
        /* ── Medicine list ─────────────────────────────────────────────── */
        <>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 150 }}
            showsVerticalScrollIndicator={false}
          >
            {/* Confidence bar */}
            {overallConfidence > 0 && (
              <FadeCard delay={0}>
                <ConfidenceBar value={overallConfidence} />
              </FadeCard>
            )}

            {/* Low confidence global warning */}
            {overallConfidence > 0 && overallConfidence < 0.65 && (
              <FadeCard delay={50}>
                <View style={sty.globalWarnBanner}>
                  <Ionicons name="warning" size={20} color={fg('#F59E0B')} style={{ marginRight: 10, marginTop: 1 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={sty.globalWarnTitle}>Low Confidence Scan</Text>
                    <Text style={sty.globalWarnDesc}>
                      The handwriting may have been difficult to read. Please carefully review each medicine name and dosage before saving.
                    </Text>
                  </View>
                </View>
              </FadeCard>
            )}

            {/* Medicine count heading */}
            <Text style={sty.sectionHeading}>
              Check each medicine ({medicines.length})
            </Text>

            {/* Empty state */}
            {medicines.length === 0 ? (
              <FadeCard delay={100}>
                <View style={sty.emptyState}>
                  <Ionicons name="information-circle-outline" size={36} color={COLORS.slate300} />
                  <Text style={sty.emptyStateTitle}>No medicines detected</Text>
                  <Text style={sty.emptyStateDesc}>
                    Try scanning again with better lighting or a clearer image.
                  </Text>
                  <TouchableOpacity
                    style={sty.rescanBtn}
                    onPress={() => { clearJob(); navigation.goBack(); }}
                  >
                    <Ionicons name="camera-outline" size={16} color={COLORS.brand600} />
                    <Text style={sty.rescanBtnText}>Scan Again</Text>
                  </TouchableOpacity>
                </View>
              </FadeCard>
            ) : (
              medicines.map((med, i) => (
                <MedicineCard
                  key={med.id || `med-${i}`}
                  medicine={med}
                  index={i}
                  onRemove={confirmRemove}
                  onChange={(idx, patch) => updateMedicine(idx, patch)}
                />
              ))
            )}

            {/* The AI can be wrong: the patient confirms the list against the paper */}
            {medicines.length > 0 && (
              <TouchableOpacity
                style={sty.confirmRow}
                onPress={() => setConfirmed((v) => !v)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: confirmed }}
                activeOpacity={0.8}
              >
                <Ionicons name={confirmed ? 'checkbox' : 'square-outline'} size={24} color={COLORS.brand600} />
                <Text style={sty.confirmText}>
                  I checked this against my prescription. The AI can make mistakes, so compare each name, dose and timing with the photo.
                </Text>
              </TouchableOpacity>
            )}

            {/* Data note */}
            {medicines.length > 0 && (
              <View style={sty.dataNoteRow}>
                <Ionicons name="shield-checkmark-outline" size={13} color={COLORS.slate400} />
                <Text style={sty.dataNoteText}>
                  The photo is saved with your prescription. Only you, your caretaker and your doctors can see it.
                </Text>
              </View>
            )}
          </ScrollView>

          {/* ── Footer Save Button ───────────────────────────────────────── */}
          {medicines.length > 0 && (
            <View style={sty.footer}>
              <View style={sty.footerMeta}>
                <Ionicons name="checkmark-circle" size={14} color={COLORS.emerald500} />
                <Text style={sty.footerMetaText}>
                  OCR confidence: {overallConfidence > 0 ? `${Math.round(overallConfidence * 100)}%` : 'N/A'} · {medicines.length} medicine{medicines.length > 1 ? 's' : ''}
                </Text>
              </View>

              <TouchableOpacity
                style={[sty.saveBtn, (isSaving || !confirmed) && { opacity: 0.5 }]}
                onPress={handleSave}
                disabled={isSaving || !confirmed}
                activeOpacity={0.88}
              >
                {isSaving ? (
                  <>
                    <ActivityIndicator size="small" color={fg('#fff')} />
                    <Text style={sty.saveBtnText}>Saving to Pillbox…</Text>
                  </>
                ) : (
                  <>
                    <Ionicons name="save-outline" size={20} color={fg('#fff')} />
                    <Text style={sty.saveBtnText}>Save to Pillbox</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={sty.discardLink}
                onPress={handleCancel}
                disabled={isSaving}
              >
                <Text style={sty.discardLinkText}>Discard and scan again</Text>
              </TouchableOpacity>
            </View>
          )}
        </>
      )}
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const sty = StyleSheet.create({
  // ── Screen states
  centeredScreen: { flex: 1, backgroundColor: bg('#FAFAFA'), alignItems: 'center', justifyContent: 'center', padding: 28 },
  loadingCircle:  { width: 88, height: 88, borderRadius: 44, backgroundColor: COLORS.brand50, alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  loadingTitle:   { fontSize: 20, fontWeight: '700', color: COLORS.slate800, textAlign: 'center' },
  loadingDesc:    { marginTop: 8, fontSize: FONTS.sm, color: COLORS.slate500, textAlign: 'center', lineHeight: 22 },
  failTitle:      { marginTop: 16, fontSize: 20, fontWeight: '700', color: COLORS.slate800, textAlign: 'center' },
  failDesc:       { marginTop: 8, fontSize: FONTS.sm, color: COLORS.slate600, textAlign: 'center', lineHeight: 22, maxWidth: 280 },
  retryBtn:       { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 28, backgroundColor: COLORS.brand600, paddingHorizontal: 28, paddingVertical: 14, borderRadius: 14 },
  retryBtnText:   { color: fg('#fff'), fontWeight: '700', fontSize: 15 },

  // ── Header
  header:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: bg('#fff'), borderBottomWidth: 1, borderBottomColor: bd('#E5E7EB') },
  headerBtn:      { padding: 8 },
  headerTitle:    { fontSize: 17, fontWeight: '700', color: COLORS.slate800 },
  headerSubtitle: { fontSize: 11, color: COLORS.slate400, marginTop: 1 },

  // ── Confidence bar
  confBar:        { backgroundColor: bg('#fff'), borderRadius: RADIUS.lg, padding: SPACING.lg, marginBottom: SPACING.md, borderWidth: 1, borderColor: COLORS.border },
  confBarLabel:   { fontSize: FONTS.sm, fontWeight: FONTS.bold, color: COLORS.slate600 },
  confBarPct:     { fontSize: FONTS.sm, fontWeight: FONTS.bold },
  confBarTrack:   { height: 8, backgroundColor: COLORS.slate100, borderRadius: 4, overflow: 'hidden' },
  confBarFill:    { height: 8, borderRadius: 4 },
  confBarHint:    { fontSize: FONTS.xs, marginTop: 6 },

  // ── Banners
  globalWarnBanner: { backgroundColor: bg('#FFFBEB'), borderWidth: 1, borderColor: bd('#FDE68A'), padding: 14, borderRadius: RADIUS.lg, marginBottom: SPACING.md, flexDirection: 'row', alignItems: 'flex-start' },
  globalWarnTitle:  { fontWeight: '700', color: fg('#92400E'), fontSize: FONTS.sm },
  globalWarnDesc:   { color: fg('#B45309'), fontSize: FONTS.xs, marginTop: 3, lineHeight: 19 },

  // ── Medicine list
  sectionHeading: { fontSize: FONTS.base, fontWeight: FONTS.bold, color: COLORS.slate700, marginBottom: 10 },
  medCard:        { backgroundColor: bg('#fff'), borderRadius: RADIUS.lg, padding: SPACING.lg, marginBottom: 10, borderWidth: 1, borderColor: COLORS.border },
  medIcon:        { width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.brand50, alignItems: 'center', justifyContent: 'center' },
  medName:        { fontSize: FONTS.base, fontWeight: FONTS.bold, color: COLORS.slate800, textTransform: 'capitalize' },
  medMeta:        { fontSize: FONTS.xs, color: COLORS.slate400, marginTop: 2 },
  timingRow:      { flexDirection: 'row', gap: 6, marginTop: 7, flexWrap: 'wrap' },
  timePill:       { backgroundColor: COLORS.brand50, paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full },
  timePillText:   { fontSize: 10, fontWeight: FONTS.bold, color: COLORS.brand700 },
  medInstr:       { fontSize: FONTS.xs, color: COLORS.slate500, marginTop: 6, fontStyle: 'italic', lineHeight: 17 },
  confBadge:      { borderRadius: RADIUS.full, paddingHorizontal: 8, paddingVertical: 3 },
  confText:       { fontSize: 10, fontWeight: FONTS.bold },
  removeBtn:      { width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.red50, alignItems: 'center', justifyContent: 'center' },
  warnRow:        { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, backgroundColor: COLORS.amber50, borderRadius: RADIUS.sm, padding: 8, borderWidth: 1, borderColor: bd('#FDE68A') },
  warnText:       { fontSize: FONTS.xs, color: COLORS.amber700, flex: 1, lineHeight: 17 },

  // ── Editing
  fieldRow:       { flexDirection: 'row', gap: 10, marginBottom: 10, flexWrap: 'wrap' },
  fieldLabel:     { fontSize: 11, fontWeight: '700', color: COLORS.slate500, marginBottom: 4 },
  fieldInput:     { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, paddingHorizontal: 10, paddingVertical: Platform.OS === 'ios' ? 10 : 6, fontSize: 14, color: COLORS.slate800, backgroundColor: bg('#F7F9FC') },
  slotChip:       { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: COLORS.border, backgroundColor: bg('#fff') },
  slotChipOn:     { backgroundColor: COLORS.brand600, borderColor: COLORS.brand600 },
  slotChipText:   { fontSize: 12, fontWeight: '700', color: COLORS.slate600 },
  slotChipTextOn: { color: fg('#fff') },
  confirmRow:     { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 8, padding: 14, borderRadius: RADIUS.lg, backgroundColor: COLORS.brand50, borderWidth: 1, borderColor: COLORS.brand200 },
  confirmText:    { flex: 1, fontSize: 13, lineHeight: 19, color: COLORS.slate700 },

  // ── Empty state
  emptyState:      { alignItems: 'center', gap: 10, backgroundColor: bg('#fff'), borderRadius: RADIUS.xl, padding: SPACING.xl, borderWidth: 1, borderColor: COLORS.border },
  emptyStateTitle: { fontSize: FONTS.lg, fontWeight: FONTS.bold, color: COLORS.slate700 },
  emptyStateDesc:  { fontSize: FONTS.sm, color: COLORS.slate500, textAlign: 'center', lineHeight: 20 },
  rescanBtn:       { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: COLORS.brand50, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.brand200 },
  rescanBtnText:   { color: COLORS.brand700, fontWeight: FONTS.bold, fontSize: FONTS.sm },

  // ── Data note
  dataNoteRow:  { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12, paddingHorizontal: 4 },
  dataNoteText: { fontSize: FONTS.xs, color: COLORS.slate400, flex: 1, lineHeight: 16 },

  // ── Original image overlay
  backToListWrap: { position: 'absolute', bottom: 28, width: '100%', alignItems: 'center' },
  backToListBtn:  { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: bg('#FFFFFF'), paddingHorizontal: 24, paddingVertical: 12, borderRadius: RADIUS.full },
  backToListText: { fontWeight: '700', color: COLORS.slate800, fontSize: FONTS.sm },

  // ── Footer
  footer:        { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: bg('#fff'), borderTopWidth: 1, borderTopColor: bd('#E5E7EB'), paddingHorizontal: 20, paddingTop: 14, paddingBottom: Platform.OS === 'ios' ? 36 : 24 },
  footerMeta:    { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 10 },
  footerMetaText:{ fontSize: FONTS.xs, color: COLORS.slate500 },
  saveBtn:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: COLORS.brand600, borderRadius: 16, paddingVertical: 16 },
  saveBtnText:   { color: fg('#fff'), fontWeight: '700', fontSize: 16 },
  discardLink:   { alignItems: 'center', paddingVertical: 10 },
  discardLinkText:{ fontSize: FONTS.xs, color: COLORS.slate400 },
});
