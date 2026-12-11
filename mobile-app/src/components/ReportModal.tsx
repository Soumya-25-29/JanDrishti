import React, { useEffect, useRef, useState } from 'react';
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
  'Police & Law Enforcement',
  'Transport & RTO',
  'Ration & Welfare Schemes',
  'Other',
];

const LOCAL_HINTS: Array<{ category: string; words: string[] }> = [
  { category: 'Police & Law Enforcement', words: ['police', 'fir', 'thana', 'constable', 'traffic', 'challan', 'passport', 'patrol', 'lockup'] },
  { category: 'Land & Revenue', words: ['land', 'patta', 'mutation', 'tehsil', 'tahsildar', 'registry', 'revenue', 'plot', 'demarcation', 'caste', 'income certificate', 'domicile', 'ror'] },
  { category: 'Transport & RTO', words: ['rto', 'driving license', 'driving licence', 'license', 'licence', 'vehicle', 'permit', 'transport', 'bus', 'auto'] },
  { category: 'Ration & Welfare Schemes', words: ['ration', 'pds', 'dealer', 'rice', 'wheat', 'kerosene', 'pension', 'awas', 'welfare', 'subsidy', 'scheme', 'grain'] },
  { category: 'Electricity', words: ['electricity', 'electric', 'power', 'current', 'bijli', 'transformer', 'pole', 'wire', 'voltage', 'meter', 'outage', 'blackout', 'streetlight'] },
  { category: 'Water & Sanitation', words: ['water', 'pani', 'pipeline', 'pipe', 'tank', 'tap', 'borewell', 'handpump', 'sewage', 'sewer', 'drain', 'drainage', 'sanitation', 'toilet', 'leak'] },
  { category: 'Health', words: ['hospital', 'clinic', 'doctor', 'medicine', 'tablet', 'phc', 'ambulance', 'nurse', 'medical', 'health', 'patient', 'injection', 'icu'] },
  { category: 'Education', words: ['school', 'college', 'teacher', 'classroom', 'scholarship', 'student', 'textbook', 'exam', 'hostel', 'midday'] },
  { category: 'Municipal & Urban Services', words: ['garbage', 'trash', 'waste', 'municipal', 'municipality', 'corporation', 'sweeping', 'mosquito', 'park', 'birth certificate', 'death certificate', 'property tax'] },
  { category: 'Public Works & Roads', words: ['road', 'highway', 'asphalt', 'bitumen', 'footpath', 'pothole', 'culvert', 'bridge', 'pwd', 'construction', 'street repair'] },
];

const PROJECT_DEFAULT_CAT: Record<string, string> = {
  Roads: 'Public Works & Roads',
  Schools: 'Education',
  Hospitals: 'Health',
  'Drinking Water': 'Water & Sanitation',
  Drainage: 'Water & Sanitation',
};

function detectLocalCategory(text: string): { category: string; matched: string[] } | null {
  const lower = text.toLowerCase();
  let best: string | null = null;
  let bestMatched: string[] = [];
  for (const h of LOCAL_HINTS) {
    const matched: string[] = [];
    for (const w of h.words) {
      if (lower.includes(w)) matched.push(w);
    }
    if (matched.length > bestMatched.length) {
      bestMatched = matched;
      best = h.category;
    }
  }
  return best ? { category: best, matched: bestMatched.slice(0, 3) } : null;
}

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
  project?: Project | null;
  projects?: Project[];
  onClose: () => void;
  onSubmitted: (receipt?: { complaint_code: string }) => void;
}

export default function ReportModal({ visible, project = null, projects = [], onClose, onSubmitted }: Props) {
  const defaultCat = project ? PROJECT_DEFAULT_CAT[project.category] || 'Public Works & Roads' : 'Public Works & Roads';
  const [title, setTitle] = useState('');
  const [selectedProjId, setSelectedProjId] = useState<string>(project?.id || '');
  const [department, setDepartment] = useState(project?.officer_department || '');
  const [locationDetail, setLocationDetail] = useState(project?.ward || '');
  const [suggestedProj, setSuggestedProj] = useState<{
    id: string;
    project_code: string;
    title: string;
  } | null>(null);
  const [serviceCategory, setServiceCategory] = useState(defaultCat);
  const [manualCategoryLock, setManualCategoryLock] = useState(false);
  const [aiDetectedCat, setAiDetectedCat] = useState<string | null>(null);
  const [aiMatchedWords, setAiMatchedWords] = useState<string[]>([]);
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [incidentDate, setIncidentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [namedOfficial, setNamedOfficial] = useState('');
  const [amountDemanded, setAmountDemanded] = useState('');
  const [showOptional, setShowOptional] = useState(false);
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
  const [submitting, setSubmitting] = useState(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (visible) {
      const nextDefault = project
        ? PROJECT_DEFAULT_CAT[project.category] || 'Public Works & Roads'
        : 'Public Works & Roads';
      setServiceCategory(nextDefault);
      setDepartment(project?.officer_department || '');
      setLocationDetail(project?.ward || '');
      setSelectedProjId(project?.id || '');
      setManualCategoryLock(false);
      setAiDetectedCat(null);
      setAiMatchedWords([]);
    }
  }, [visible, project]);

  const runPrecheck = async (textVal?: string, forceUnlock = false) => {
    const val = (textVal ?? description).trim();
    if (!val) return;

    const locked = forceUnlock ? false : manualCategoryLock;
    if (forceUnlock) setManualCategoryLock(false);

    const localHit = detectLocalCategory(val);
    if (!locked && localHit) {
      setServiceCategory(localHit.category);
      setAiDetectedCat(localHit.category);
      setAiMatchedWords(localHit.matched);
    }

    setAiAnalyzing(true);
    try {
      const res = await mobileApi.precheckComplaint({
        description: val,
        department: department.trim() || project?.officer_department || '',
        location: locationDetail.trim() || project?.ward || '',
      });
      setPiiWarnings(res.piiDetected);
      setSuggestedProj(res.suggestedProject);
      if (
        !locked &&
        res.suggestedServiceCategory?.auto_detected &&
        res.suggestedServiceCategory.service_category
      ) {
        const picked = SERVICE_CATEGORIES.includes(res.suggestedServiceCategory.service_category)
          ? res.suggestedServiceCategory.service_category
          : 'Other';
        setServiceCategory(picked);
        setAiDetectedCat(picked);
        if (res.suggestedServiceCategory.matched_keywords?.length) {
          setAiMatchedWords(res.suggestedServiceCategory.matched_keywords);
        }
      }
    } catch {
      // Optional server check; local detection already runs
    } finally {
      setAiAnalyzing(false);
    }
  };

  const handleDescriptionChange = (text: string) => {
    setDescription(text);
    if (!manualCategoryLock) {
      const localHit = detectLocalCategory(text);
      if (localHit) {
        setServiceCategory(localHit.category);
        setAiDetectedCat(localHit.category);
        setAiMatchedWords(localHit.matched);
      } else if (!text.trim()) {
        setAiDetectedCat(null);
        setAiMatchedWords([]);
      }
    }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (text.trim().length >= 3) {
      debounceRef.current = setTimeout(() => {
        runPrecheck(text);
      }, 350);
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
    if (!description.trim()) {
      Alert.alert('Missing details', 'Please describe the incident you observed.');
      return;
    }

    setSubmitting(true);
    try {
      const activeProjectId = project?.id || selectedProjId || undefined;
      const res = await mobileApi.submitComplaint({
        project_id: activeProjectId,
        title: title.trim() || `${serviceCategory} Grievance`,
        service_category: serviceCategory,
        department_involved: department.trim() || project?.officer_department || serviceCategory,
        location_detail: locationDetail.trim() || project?.ward || undefined,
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
        'Complaint Acknowledged',
        `Complaint ID: ${ack.complaint_code}\n\nNext Step: ${ack.nextStep}\n\n${ack.dueProcessNotice}`
      );
      setTitle('');
      setDescription('');
      setDepartment(project?.officer_department || '');
      setLocationDetail(project?.ward || '');
      setSelectedProjId(project?.id || '');
      setSuggestedProj(null);
      setPhotoUri(null);
      setCoords(null);
      setPiiWarnings([]);
      setAiDetectedCat(null);
      setManualCategoryLock(false);
      onSubmitted({ complaint_code: ack.complaint_code });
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
            <Text style={styles.eyebrow}>
              {project ? project.project_code : 'JanDrishti Citizen Report'}
            </Text>
            <Text style={styles.headerTitle} numberOfLines={1}>
              Submit a Complaint
            </Text>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={24} color="#334155" />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          {project ? (
            <Text style={styles.projectBanner}>{project.title}</Text>
          ) : null}

          <Text style={styles.label}>Incident Description *</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            multiline
            numberOfLines={4}
            placeholder="Describe what happened (AI auto-selects category)..."
            value={description}
            onChangeText={handleDescriptionChange}
            onBlur={() => runPrecheck()}
          />

          <View style={styles.aiPillRow}>
            {aiAnalyzing ? (
              <ActivityIndicator size="small" color="#4338CA" />
            ) : (
              <Ionicons name="sparkles" size={14} color="#4338CA" />
            )}
            <Text style={styles.aiPillText}>
              {aiAnalyzing
                ? 'AI identifying Service Category...'
                : aiDetectedCat
                  ? `AI Identified: ${aiDetectedCat}${aiMatchedWords.length ? ` (${aiMatchedWords.join(', ')})` : ''}`
                  : 'Describe your incident above — AI automatically selects Service Category'}
            </Text>
            {description.trim().length > 0 && (manualCategoryLock || !aiDetectedCat) && (
              <TouchableOpacity onPress={() => runPrecheck(description, true)}>
                <Text style={styles.aiResetLink}>Auto-Detect</Text>
              </TouchableOpacity>
            )}
          </View>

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
                onPress={() => {
                  setManualCategoryLock(true);
                  setServiceCategory(type);
                }}
                style={[styles.chip, serviceCategory === type && styles.chipActive]}
              >
                <Text style={[styles.chipText, serviceCategory === type && styles.chipTextActive]}>
                  {type}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {!project && (
            <>
              <Text style={styles.label}>Department / Location (Optional)</Text>
              <View style={styles.rowGap}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Department / Office"
                  value={department}
                  onChangeText={setDepartment}
                />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Ward / District"
                  value={locationDetail}
                  onChangeText={setLocationDetail}
                />
              </View>
              {suggestedProj && !selectedProjId && (
                <TouchableOpacity
                  style={styles.aiPillRow}
                  onPress={() => setSelectedProjId(suggestedProj.id)}
                >
                  <Ionicons name="link" size={14} color="#4338CA" />
                  <Text style={styles.aiPillText}>
                    Suggested Work: {suggestedProj.project_code} — Tap to link
                  </Text>
                </TouchableOpacity>
              )}
            </>
          )}

          <Text style={styles.label}>Evidence Image (Optional)</Text>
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

          <Text style={styles.label}>Privacy Preference</Text>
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
            Anonymous mode stores no personal details, though specifics in text or photos could still identify you.
          </Text>

          {confidentialityMode !== 'anonymous' && (
            <>
              <Text style={styles.label}>Your Name &amp; Contact (Optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="Your Name"
                value={citizenName}
                onChangeText={setCitizenName}
              />
              <TextInput
                style={[styles.input, { marginTop: 8 }]}
                placeholder="Phone / Email (Optional)"
                value={citizenPhone}
                onChangeText={(v) => {
                  setCitizenPhone(v);
                  setContactPreference(v.trim() ? 'SMS' : 'Portal Only');
                }}
              />
            </>
          )}

          <TouchableOpacity
            style={styles.optionalToggle}
            onPress={() => setShowOptional(!showOptional)}
          >
            <Ionicons
              name={showOptional ? 'chevron-up' : 'chevron-down'}
              size={16}
              color="#4338CA"
            />
            <Text style={styles.optionalToggleText}>
              {showOptional
                ? 'Hide Optional Details'
                : 'Optional Details (Title, Date, Official, Amount)'}
            </Text>
          </TouchableOpacity>

          {showOptional && (
            <View style={styles.optionalBox}>
              <TextInput
                style={styles.input}
                placeholder="Short Title (optional)"
                value={title}
                onChangeText={setTitle}
              />
              <TextInput
                style={[styles.input, { marginTop: 8 }]}
                value={incidentDate}
                onChangeText={setIncidentDate}
                placeholder="Incident Date (YYYY-MM-DD)"
              />
              <View style={[styles.rowGap, { marginTop: 8 }]}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Named Official (optional)"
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
              {!project && projects.length > 0 && (
                <>
                  <Text style={styles.label}>Link Public Project (Optional)</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 2 }}>
                    <View style={styles.chipsWrap}>
                      <TouchableOpacity
                        onPress={() => setSelectedProjId('')}
                        style={[styles.chip, !selectedProjId && styles.privacyChipActive]}
                      >
                        <Text style={[styles.chipText, !selectedProjId && styles.chipTextActive]}>
                          Auto-Match
                        </Text>
                      </TouchableOpacity>
                      {projects.map((p) => (
                        <TouchableOpacity
                          key={p.id}
                          onPress={() => setSelectedProjId(p.id)}
                          style={[styles.chip, selectedProjId === p.id && styles.privacyChipActive]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              selectedProjId === p.id && styles.chipTextActive,
                            ]}
                          >
                            {p.project_code}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </ScrollView>
                </>
              )}
            </View>
          )}

          <TouchableOpacity
            style={[styles.submitBtn, submitting && { opacity: 0.6 }]}
            onPress={handleSubmit}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.submitBtnText}>Submit Report</Text>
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
  aiPillRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  aiPillText: { flex: 1, fontSize: 11, fontWeight: '700', color: '#312E81' },
  aiResetLink: { fontSize: 11, fontWeight: '800', color: '#4F46E5', textDecorationLine: 'underline' },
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
  optionalToggle: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  optionalToggleText: { fontSize: 12, fontWeight: '700', color: '#4338CA' },
  optionalBox: { marginTop: 8 },
  submitBtn: {
    marginTop: 18,
    backgroundColor: '#4F46E5',
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
