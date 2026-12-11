import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { mobileApi } from '../api';
import type { Project } from '../types';

const SERVICE_CATEGORIES = [
  'Public Works & Roads',
  'Municipal & Urban Services',
  'Water & Sanitation',
  'Electricity',
  'Education',
  'Health',
  'Land & Revenue',
  'Other',
];

const PRIVACY_OPTIONS: Array<{ id: 'anonymous' | 'confidential' | 'identified'; label: string }> = [
  { id: 'anonymous', label: 'Anonymous' },
  { id: 'confidential', label: 'Confidential' },
  { id: 'identified', label: 'Identified' },
];

function maskPiiLocally(text: string): string {
  return text
    .replace(/(?:\+91[\s-]?)?[6-9]\d{9}\b/g, '[REDACTED-PHONE]')
    .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[REDACTED-ID]')
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/gi, '[REDACTED-PAN]')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED-EMAIL]');
}

interface Props {
  visible: boolean;
  project: Project | null;
  onClose: () => void;
  onSubmitted: (receipt?: { complaint_code: string; tracking_key: string }) => void;
}

export default function ReportModal({ visible, project, onClose, onSubmitted }: Props) {
  const [title, setTitle] = useState('');
  const [serviceCategory, setServiceCategory] = useState('Public Works & Roads');
  const [incidentDate, setIncidentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [namedOfficial, setNamedOfficial] = useState('');
  const [amountDemanded, setAmountDemanded] = useState('');
  const [confidentialityMode, setConfidentialityMode] = useState<
    'anonymous' | 'confidential' | 'identified'
  >('anonymous');
  const [contactPreference, setContactPreference] = useState('Portal Only');
  const [citizenName, setCitizenName] = useState('');
  const [citizenPhone, setCitizenPhone] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [piiWarnings, setPiiWarnings] = useState<Array<{ type: string; count: number }>>([]);
  const [confirmFictional, setConfirmFictional] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!project) return null;

  const handlePiiCheck = async () => {
    if (!description.trim()) return;
    try {
      const res = await mobileApi.precheckComplaint({
        description: description.trim(),
        department: project.officer_department,
        location: project.ward,
      });
      setPiiWarnings(res.piiDetected);
    } catch {
      // Optional check
    }
  };

  const handleCaptureLocation = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Location access helps verify proximity.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    } catch {
      Alert.alert('GPS unavailable', 'Could not fetch GPS coordinates on this device.');
    } finally {
      setLocating(false);
    }
  };

  const handlePickPhoto = async (useCamera: boolean) => {
    try {
      if (useCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permission needed', 'Camera permission is required to capture evidence.');
          return;
        }
        const res = await ImagePicker.launchCameraAsync({ quality: 0.7 });
        if (!res.canceled && res.assets[0]) setPhotoUri(res.assets[0].uri);
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permission needed', 'Gallery permission is required to choose an image.');
          return;
        }
        const res = await ImagePicker.launchImageLibraryAsync({ quality: 0.7 });
        if (!res.canceled && res.assets[0]) setPhotoUri(res.assets[0].uri);
      }
    } catch {
      Alert.alert('Photo error', 'Unable to open camera or gallery.');
    }
  };

  const handleSubmit = async () => {
    if (description.trim().length < 30) {
      Alert.alert(
        'More detail needed',
        'Please write at least 30 characters describing the issue (fictional demo text).'
      );
      return;
    }
    if (!confirmFictional) {
      Alert.alert('Confirmation required', 'Please confirm this submission uses fictional demo data only.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await mobileApi.submitComplaint({
        project_id: project.id,
        title: title.trim() || `${serviceCategory} Grievance`,
        service_category: serviceCategory,
        department_involved: project.officer_department,
        location_detail: project.ward,
        named_official: namedOfficial.trim() || undefined,
        amount_demanded: amountDemanded.trim() || undefined,
        citizen_name: confidentialityMode === 'anonymous' ? undefined : citizenName.trim() || undefined,
        citizen_phone: confidentialityMode === 'anonymous' ? undefined : citizenPhone.trim() || undefined,
        incident_date: incidentDate.trim() || undefined,
        contact_preference: confidentialityMode === 'anonymous' ? 'Portal Only' : contactPreference,
        confidentiality_mode: confidentialityMode,
        description: description.trim(),
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
        photoUri,
      });
      const ack = res.acknowledgement;
      Alert.alert(
        'Complaint Acknowledged — Save Your Key',
        `Complaint ID: ${ack.complaint_code}\nSecret Key: ${ack.tracking_key}\n(Save this key — it cannot be recovered!)\n\nNext Step: ${ack.nextStep}\n\n${ack.dueProcessNotice}`
      );
      setTitle('');
      setDescription('');
      setPhotoUri(null);
      setCoords(null);
      setPiiWarnings([]);
      setConfirmFictional(false);
      onSubmitted({ complaint_code: ack.complaint_code, tracking_key: ack.tracking_key });
      onClose();
    } catch (err) {
      Alert.alert('Submission failed', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>{project.project_code}</Text>
            <Text style={styles.headerTitle} numberOfLines={1}>
              Submit Grievance (Fictional Demo)
            </Text>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={24} color="#334155" />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          <Text style={styles.demoNotice}>
            Demo prototype: use fictional data only. Never enter real names, phone numbers, or allegations.
          </Text>
          <Text style={styles.projectBanner}>{project.title}</Text>

          <Text style={styles.label}>Title (Optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="E.g., Road resurfacing delay / irregular demand"
            value={title}
            onChangeText={setTitle}
          />

          <Text style={styles.label}>Incident Description * (Min 30 chars: {description.trim().length}/30)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            multiline
            numberOfLines={4}
            placeholder="Describe what happened clearly (fictional demo example)..."
            value={description}
            onChangeText={setDescription}
            onBlur={handlePiiCheck}
          />

          {piiWarnings.length > 0 && confidentialityMode !== 'identified' && (
            <View style={styles.piiBox}>
              <Text style={styles.piiTitle}>
                Privacy Alert: Found {piiWarnings.map((p) => p.type).join(', ')} in description
              </Text>
              <TouchableOpacity
                style={styles.piiBtn}
                onPress={() => {
                  setDescription((d) => maskPiiLocally(d));
                  setPiiWarnings([]);
                }}
              >
                <Text style={styles.piiBtnText}>One-Tap Mask Sensitive Details</Text>
              </TouchableOpacity>
            </View>
          )}

          <Text style={styles.label}>Service Category *</Text>
          <View style={styles.chipsWrap}>
            {SERVICE_CATEGORIES.map((type) => (
              <TouchableOpacity
                key={type}
                onPress={() => setServiceCategory(type)}
                style={[styles.chip, serviceCategory === type && styles.chipActive]}
              >
                <Text style={[styles.chipText, serviceCategory === type && styles.chipTextActive]}>
                  {type}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Incident Date (YYYY-MM-DD, not future)</Text>
          <TextInput
            style={styles.input}
            value={incidentDate}
            onChangeText={setIncidentDate}
            placeholder="2026-12-11"
          />

          <Text style={styles.label}>Optional Named Official / Amount Demanded (₹)</Text>
          <View style={styles.rowGap}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="Official (fictional)"
              value={namedOfficial}
              onChangeText={setNamedOfficial}
            />
            <TextInput
              style={[styles.input, { width: 110 }]}
              keyboardType="numeric"
              placeholder="Amount ₹"
              value={amountDemanded}
              onChangeText={setAmountDemanded}
            />
          </View>

          <Text style={styles.label}>Evidence Image (JPG / PNG, max 5 MB)</Text>
          <View style={styles.rowGap}>
            <TouchableOpacity style={styles.actionBtn} onPress={() => handlePickPhoto(true)}>
              <Ionicons name="camera" size={18} color="#4F46E5" />
              <Text style={styles.actionBtnText}>Camera</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionBtn} onPress={() => handlePickPhoto(false)}>
              <Ionicons name="images" size={18} color="#4F46E5" />
              <Text style={styles.actionBtnText}>Gallery</Text>
            </TouchableOpacity>
          </View>
          {photoUri && (
            <View style={styles.previewWrap}>
              <Image source={{ uri: photoUri }} style={styles.previewImg} />
              <TouchableOpacity onPress={() => setPhotoUri(null)}>
                <Text style={styles.removeText}>Remove Image</Text>
              </TouchableOpacity>
            </View>
          )}

          <Text style={styles.label}>Site Location Verification (GPS)</Text>
          <TouchableOpacity style={styles.gpsBtn} onPress={handleCaptureLocation} disabled={locating}>
            {locating ? (
              <ActivityIndicator size="small" color="#047857" />
            ) : (
              <Ionicons name="location" size={18} color="#047857" />
            )}
            <Text style={styles.gpsBtnText}>
              {coords
                ? `GPS: ${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`
                : 'Tag Device GPS'}
            </Text>
          </TouchableOpacity>

          <Text style={styles.label}>Confidentiality Level</Text>
          <View style={styles.chipsWrap}>
            {PRIVACY_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.id}
                onPress={() => {
                  setConfidentialityMode(opt.id);
                  if (opt.id === 'anonymous') setContactPreference('Portal Only');
                }}
                style={[styles.chip, confidentialityMode === opt.id && styles.privacyChipActive]}
              >
                <Text
                  style={[
                    styles.chipText,
                    confidentialityMode === opt.id && styles.chipTextActive,
                  ]}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.privacyNotice}>
            Limits of Anonymity: Anonymous mode stores no identity details, but text, photos, or timing could still identify you. Losing your Tracking Key makes recovery impossible.
          </Text>

          {confidentialityMode !== 'anonymous' && (
            <>
              <Text style={styles.label}>Fictional Name &amp; Contact (Hidden if Confidential)</Text>
              <TextInput
                style={styles.input}
                placeholder="Demo Citizen Name"
                value={citizenName}
                onChangeText={setCitizenName}
              />
              <TextInput
                style={[styles.input, { marginTop: 8 }]}
                placeholder="Demo Phone / Email (Optional)"
                value={citizenPhone}
                onChangeText={(v) => {
                  setCitizenPhone(v);
                  setContactPreference(v.trim() ? 'SMS' : 'Portal Only');
                }}
              />
            </>
          )}

          <TouchableOpacity
            style={[styles.confirmRow, confirmFictional && styles.confirmRowActive]}
            onPress={() => setConfirmFictional(!confirmFictional)}
          >
            <Ionicons
              name={confirmFictional ? 'checkbox' : 'square-outline'}
              size={20}
              color={confirmFictional ? '#4338CA' : '#64748B'}
            />
            <Text style={styles.confirmText}>
              I confirm this submission uses fictional demo data only.
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.submitBtn, submitting && { opacity: 0.6 }]}
            onPress={handleSubmit}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.submitBtnText}>Submit &amp; Generate Tracking Key</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 48,
    paddingBottom: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  eyebrow: { fontSize: 11, fontWeight: '700', color: '#4F46E5' },
  headerTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  closeBtn: { padding: 6 },
  body: { padding: 16, paddingBottom: 40 },
  demoNotice: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    color: '#92400E',
    padding: 10,
    borderRadius: 10,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 10,
  },
  projectBanner: {
    backgroundColor: '#EEF2FF',
    color: '#3730A3',
    padding: 12,
    borderRadius: 10,
    fontWeight: '700',
    fontSize: 13,
    marginBottom: 8,
  },
  label: { fontSize: 12, fontWeight: '700', color: '#475569', marginTop: 12, marginBottom: 6 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  chipActive: { backgroundColor: '#E11D48', borderColor: '#E11D48' },
  privacyChipActive: { backgroundColor: '#4F46E5', borderColor: '#4F46E5' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  chipTextActive: { color: '#FFFFFF' },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  textArea: { minHeight: 96, textAlignVertical: 'top' },
  piiBox: {
    marginTop: 8,
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    borderRadius: 10,
    padding: 10,
  },
  piiTitle: { fontSize: 11, fontWeight: '800', color: '#9F1239' },
  piiBtn: {
    marginTop: 6,
    backgroundColor: '#BE123C',
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  piiBtnText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  rowGap: { flexDirection: 'row', gap: 10 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#EEF2FF',
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  actionBtnText: { fontSize: 13, fontWeight: '700', color: '#4338CA' },
  previewWrap: { marginTop: 10, alignItems: 'flex-start' },
  previewImg: { width: '100%', height: 180, borderRadius: 10 },
  removeText: { color: '#E11D48', fontSize: 12, fontWeight: '700', marginTop: 6 },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    padding: 12,
    borderRadius: 10,
  },
  gpsBtnText: { fontSize: 13, fontWeight: '700', color: '#047857' },
  privacyNotice: { fontSize: 11, color: '#64748B', marginTop: 6, lineHeight: 16 },
  confirmRow: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  confirmRowActive: { backgroundColor: '#EEF2FF', borderColor: '#C7D2FE' },
  confirmText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#1E293B' },
  submitBtn: {
    marginTop: 18,
    backgroundColor: '#4F46E5',
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
