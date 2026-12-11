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
import type { AiClassification, Project, RelatedComplaint } from '../types';

const ISSUE_TYPES = [
  'Poor Quality',
  'Incomplete Work',
  'Delayed Work',
  'Overbilling / Fraud',
  'Ghost Project',
];

const PRIVACY_OPTIONS: Array<{ id: 'anonymous' | 'restricted' | 'standard'; label: string }> = [
  { id: 'anonymous', label: 'Anonymous' },
  { id: 'restricted', label: 'Restricted (Officer Only)' },
  { id: 'standard', label: 'Named' },
];

interface Props {
  visible: boolean;
  project: Project | null;
  onClose: () => void;
  onSubmitted: () => void;
}

export default function ReportModal({ visible, project, onClose, onSubmitted }: Props) {
  const [issueType, setIssueType] = useState('Poor Quality');
  const [incidentDate, setIncidentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [confidentialityMode, setConfidentialityMode] = useState<
    'anonymous' | 'restricted' | 'standard'
  >('anonymous');
  const [contactPreference, setContactPreference] = useState('Anonymous / None');
  const [citizenName, setCitizenName] = useState('');
  const [citizenPhone, setCitizenPhone] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [analyzingAi, setAnalyzingAi] = useState(false);
  const [aiResult, setAiResult] = useState<AiClassification | null>(null);
  const [relatedMatches, setRelatedMatches] = useState<RelatedComplaint[]>([]);
  const [submitting, setSubmitting] = useState(false);

  if (!project) return null;

  const handleAnalyzeAi = async () => {
    if (!description.trim()) {
      Alert.alert('Enter details first', 'Describe the incident before running AI classification.');
      return;
    }
    setAnalyzingAi(true);
    try {
      const res = await mobileApi.classifyComplaint({
        description: description.trim(),
        issue_type: issueType,
        project_id: project.id,
      });
      setAiResult(res.classification);
      setRelatedMatches(res.relatedComplaints);
    } catch {
      Alert.alert('AI Analysis Unavailable', 'You can still pick a category manually and submit.');
    } finally {
      setAnalyzingAi(false);
    }
  };

  const handleCaptureLocation = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Location access helps verify you are near the site.');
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
          Alert.alert('Permission needed', 'Camera permission is required to snap evidence.');
          return;
        }
        const res = await ImagePicker.launchCameraAsync({ quality: 0.7 });
        if (!res.canceled && res.assets[0]) setPhotoUri(res.assets[0].uri);
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permission needed', 'Gallery permission is required to choose a photo.');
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
    if (!description.trim()) {
      Alert.alert('Missing details', 'Please describe the problem or irregularity you observed.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await mobileApi.submitComplaint({
        project_id: project.id,
        citizen_name: confidentialityMode === 'anonymous' ? undefined : citizenName.trim() || undefined,
        citizen_phone: confidentialityMode === 'anonymous' ? undefined : citizenPhone.trim() || undefined,
        issue_type: issueType,
        incident_date: incidentDate.trim() || undefined,
        contact_preference: contactPreference,
        confidentiality_mode: confidentialityMode,
        description: description.trim(),
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
        photoUri,
      });
      const ack = res.acknowledgement;
      Alert.alert(
        'Report Submitted & Logged',
        `Tracking Code: ${ack.trackingCode}\nPrivacy: ${ack.confidentialityMode}\nAI Triage: ${ack.aiClassification.aiCategory}\nNext Step: ${ack.nextStep}`
      );
      setDescription('');
      setPhotoUri(null);
      setCoords(null);
      setAiResult(null);
      setRelatedMatches([]);
      onSubmitted();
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
              Report Grievance / Corruption
            </Text>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={24} color="#334155" />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          <Text style={styles.projectBanner}>{project.title}</Text>

          <Text style={styles.label}>What did you observe? *</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            multiline
            numberOfLines={4}
            placeholder="E.g., Contractor demanded bribe, inflated billing, road crumbling, or work stalled..."
            value={description}
            onChangeText={setDescription}
          />

          <TouchableOpacity
            style={styles.aiTriggerBtn}
            onPress={handleAnalyzeAi}
            disabled={analyzingAi}
          >
            {analyzingAi ? (
              <ActivityIndicator size="small" color="#4338CA" />
            ) : (
              <Ionicons name="sparkles" size={16} color="#4338CA" />
            )}
            <Text style={styles.aiTriggerText}>
              {analyzingAi ? 'Running NLP Check...' : 'AI Suggest Category & Check Duplicates'}
            </Text>
          </TouchableOpacity>

          {aiResult && (
            <View style={styles.aiBox}>
              <View style={styles.aiBoxHead}>
                <Text style={styles.aiTitle}>
                  AI: {aiResult.aiCategory} ({Math.round(aiResult.confidence * 100)}%)
                </Text>
                {issueType !== aiResult.suggestedIssueType && (
                  <TouchableOpacity
                    style={styles.applyChip}
                    onPress={() => setIssueType(aiResult.suggestedIssueType)}
                  >
                    <Text style={styles.applyChipText}>Apply</Text>
                  </TouchableOpacity>
                )}
              </View>
              <Text style={styles.aiMeta}>
                Suggested Type: {aiResult.suggestedIssueType} • Priority: {aiResult.priority}
              </Text>
              <Text style={styles.aiDisclaimer}>{aiResult.disclaimer}</Text>
            </View>
          )}

          {relatedMatches.length > 0 && (
            <View style={styles.dupBox}>
              <Text style={styles.dupTitle}>
                Possible Related Reports Nearby ({relatedMatches.length})
              </Text>
              {relatedMatches.map((m) => (
                <Text key={m.id} style={styles.dupItem}>
                  • {m.complaint_code} ({m.similarityPercent}% match • {m.status}) — {m.reason}
                </Text>
              ))}
            </View>
          )}

          <Text style={styles.label}>Category *</Text>
          <View style={styles.chipsWrap}>
            {ISSUE_TYPES.map((type) => (
              <TouchableOpacity
                key={type}
                onPress={() => setIssueType(type)}
                style={[styles.chip, issueType === type && styles.chipActive]}
              >
                <Text style={[styles.chipText, issueType === type && styles.chipTextActive]}>
                  {type}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Incident Date (YYYY-MM-DD)</Text>
          <TextInput
            style={styles.input}
            value={incidentDate}
            onChangeText={setIncidentDate}
            placeholder="2026-12-11"
          />

          <Text style={styles.label}>Photo Evidence (JPG/PNG/WEBP, max 5 MB)</Text>
          <View style={styles.rowGap}>
            <TouchableOpacity style={styles.actionBtn} onPress={() => handlePickPhoto(true)}>
              <Ionicons name="camera" size={18} color="#4F46E5" />
              <Text style={styles.actionBtnText}>Take Photo</Text>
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
                <Text style={styles.removeText}>Remove Photo</Text>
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
                ? `Verified GPS: ${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`
                : 'Tag My Current GPS Location'}
            </Text>
          </TouchableOpacity>

          <Text style={styles.label}>Confidentiality & Privacy Option</Text>
          <View style={styles.chipsWrap}>
            {PRIVACY_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.id}
                onPress={() => {
                  setConfidentialityMode(opt.id);
                  if (opt.id === 'anonymous') setContactPreference('Anonymous / None');
                  else if (contactPreference === 'Anonymous / None') setContactPreference('Portal Only');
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
            Limits to Anonymity: Anonymous & restricted reports hide your identity from public views, but anonymous filings cannot receive callback updates and formal legal orders may restrict confidentiality where statutory rules apply.
          </Text>

          {confidentialityMode !== 'anonymous' && (
            <>
              <Text style={styles.label}>Your Name (Visible to Assigned Staff Only if Restricted)</Text>
              <TextInput
                style={styles.input}
                placeholder="Reporter Name (Optional)"
                value={citizenName}
                onChangeText={setCitizenName}
              />

              <Text style={styles.label}>Phone Number (Optional — for status updates)</Text>
              <TextInput
                style={styles.input}
                keyboardType="phone-pad"
                placeholder="+91..."
                value={citizenPhone}
                onChangeText={(v) => {
                  setCitizenPhone(v);
                  setContactPreference(v.trim() ? 'Phone Update' : 'Portal Only');
                }}
              />
            </>
          )}

          <TouchableOpacity
            style={[styles.submitBtn, submitting && { opacity: 0.6 }]}
            onPress={handleSubmit}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.submitBtnText}>Submit Report to Govt Dashboard</Text>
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
  eyebrow: { fontSize: 11, fontWeight: '700', color: '#E11D48' },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  closeBtn: { padding: 6 },
  body: { padding: 16, paddingBottom: 40 },
  projectBanner: {
    backgroundColor: '#EEF2FF',
    color: '#3730A3',
    padding: 12,
    borderRadius: 10,
    fontWeight: '700',
    fontSize: 13,
    marginBottom: 14,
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
  aiTriggerBtn: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    paddingVertical: 9,
    borderRadius: 10,
  },
  aiTriggerText: { fontSize: 12, fontWeight: '800', color: '#4338CA' },
  aiBox: {
    marginTop: 8,
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    borderRadius: 10,
    padding: 10,
  },
  aiBoxHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  aiTitle: { fontSize: 12, fontWeight: '800', color: '#312E81' },
  applyChip: {
    backgroundColor: '#4F46E5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  applyChipText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  aiMeta: { fontSize: 11, color: '#4338CA', marginTop: 3, fontWeight: '600' },
  aiDisclaimer: { fontSize: 10, color: '#475569', marginTop: 4, fontStyle: 'italic' },
  dupBox: {
    marginTop: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 10,
    padding: 10,
  },
  dupTitle: { fontSize: 12, fontWeight: '800', color: '#92400E' },
  dupItem: { fontSize: 11, color: '#78350F', marginTop: 3 },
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
  submitBtn: {
    marginTop: 22,
    backgroundColor: '#E11D48',
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
