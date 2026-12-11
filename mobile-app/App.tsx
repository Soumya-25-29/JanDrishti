import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { formatINR, getApiUrl, mobileApi, setApiUrl } from './src/api';
import type { Complaint, Project } from './src/types';
import ProjectDetailView from './src/components/ProjectDetailView';
import QrScannerModal from './src/components/QrScannerModal';

const CATEGORIES = ['All', 'Roads', 'Schools', 'Hospitals', 'Drinking Water', 'Drainage'];

export default function App() {
  const [tab, setTab] = useState<'projects' | 'complaints'>('projects');
  const [projects, setProjects] = useState<Project[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [flaggedOnly, setFlaggedOnly] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Quick API settings modal for hackathon Wi-Fi / Render testing
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [apiInput, setApiInput] = useState(getApiUrl());
  const [qrOpen, setQrOpen] = useState(false);
  const [lookingUpCode, setLookingUpCode] = useState(false);
  const [complaintSearch, setComplaintSearch] = useState('');

  const handleTrackComplaintById = async () => {
    const q = complaintSearch.trim();
    if (!q) return;
    try {
      const res = await mobileApi.trackComplaint(q);
      const c = res.complaint;
      Alert.alert(
        `${c.complaint_code} • ${c.status}`,
        `AI Triage: ${c.aiClassification?.aiCategory || c.issue_type}\nNext Step: ${c.nextStep || 'In queue'}\nSLA: ${c.escalationLevel || 'Within SLA'}${c.resolution_note ? `\nGovt Action: ${c.resolution_note}` : ''}`
      );
    } catch {
      Alert.alert('Not Found', `No complaint found matching "${q}".`);
    }
  };

  const handleOpenByCode = async (rawCode?: string) => {
    const code = (rawCode ?? search).trim();
    if (!code) return;
    setLookingUpCode(true);
    try {
      const res = await mobileApi.getProjectDetail(code);
      setSelectedProjectId(res.project.id);
    } catch {
      Alert.alert(
        'Project not found',
        `No project matched code "${code}". Check the code (e.g., JD-2026-001) or filter the list below.`
      );
    } finally {
      setLookingUpCode(false);
    }
  };

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [pRes, cRes] = await Promise.all([
        mobileApi.getProjects({ category, search, flaggedOnly }),
        mobileApi.getComplaints(),
      ]);
      setProjects(pRes.projects);
      setComplaints(cRes.complaints);
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} (API: ${getApiUrl()})`
          : 'Unable to reach JanDrishti server'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [category, search, flaggedOnly]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleUpvote = async (id: string) => {
    try {
      await mobileApi.upvoteComplaint(id);
      loadData();
    } catch {
      Alert.alert('Error', 'Could not upvote right now.');
    }
  };

  if (selectedProjectId) {
    return (
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <ProjectDetailView
          projectId={selectedProjectId}
          onBack={() => setSelectedProjectId(null)}
          onGlobalRefresh={loadData}
        />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <StatusBar style="dark" />

        {/* Header */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={styles.logoBox}>
              <Ionicons name="eye" size={20} color="#FFFFFF" />
            </View>
            <View>
              <Text style={styles.brandTitle}>JanDrishti</Text>
              <Text style={styles.brandSub}>Citizen Public Works Monitor</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <TouchableOpacity onPress={() => setQrOpen(true)} style={styles.qrHeaderBtn}>
              <Ionicons name="qr-code-outline" size={18} color="#4F46E5" />
              <Text style={styles.qrHeaderText}>Scan QR</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setSettingsOpen(true)} style={styles.iconBtn}>
              <Ionicons name="settings-outline" size={22} color="#334155" />
            </TouchableOpacity>
          </View>
        </View>

        {tab === 'projects' ? (
          <ScrollView
            contentContainerStyle={styles.scroll}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  loadData();
                }}
              />
            }
          >
            {/* Search by Project Code / Keyword + QR Scan */}
            <View style={styles.searchRow}>
              <View style={[styles.searchBox, { flex: 1 }]}>
                <Ionicons name="search" size={18} color="#94A3B8" />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Enter project code (JD-2026-001) or area..."
                  value={search}
                  onChangeText={setSearch}
                  autoCapitalize="characters"
                  returnKeyType="search"
                  onSubmitEditing={() => {
                    if (/^jd-/i.test(search.trim())) {
                      handleOpenByCode();
                    }
                  }}
                />
                {search.length > 0 && (
                  <TouchableOpacity onPress={() => setSearch('')}>
                    <Ionicons name="close-circle" size={18} color="#94A3B8" />
                  </TouchableOpacity>
                )}
              </View>
              <TouchableOpacity
                onPress={() => setQrOpen(true)}
                style={styles.qrActionBtn}
                accessibilityLabel="Scan Project QR Code"
              >
                <Ionicons name="qr-code" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            {search.trim().length >= 3 && (
              <TouchableOpacity
                style={styles.codeLookupBtn}
                onPress={() => handleOpenByCode()}
                disabled={lookingUpCode}
              >
                <Ionicons name="open-outline" size={15} color="#4338CA" />
                <Text style={styles.codeLookupText}>
                  {lookingUpCode
                    ? `Looking up "${search.trim()}"...`
                    : `Open directly by Project Code "${search.trim().toUpperCase()}"`}
                </Text>
              </TouchableOpacity>
            )}

            {/* Category Chips */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catScroll}>
              {CATEGORIES.map((cat) => (
                <TouchableOpacity
                  key={cat}
                  onPress={() => setCategory(cat)}
                  style={[styles.catChip, category === cat && styles.catChipActive]}
                >
                  <Text style={[styles.catText, category === cat && styles.catTextActive]}>
                    {cat}
                  </Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                onPress={() => setFlaggedOnly(!flaggedOnly)}
                style={[styles.catChip, flaggedOnly && styles.flagChipActive]}
              >
                <Text style={[styles.catText, flaggedOnly && styles.catTextActive]}>
                  Red-Flagged Only
                </Text>
              </TouchableOpacity>
            </ScrollView>

            {error && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
                <TouchableOpacity onPress={() => setSettingsOpen(true)}>
                  <Text style={styles.errorLink}>Tap ⚙️ to set your laptop IP or Render API URL</Text>
                </TouchableOpacity>
              </View>
            )}

            {loading ? (
              <ActivityIndicator size="large" color="#4F46E5" style={{ marginTop: 40 }} />
            ) : (
              projects.map((p) => (
                <TouchableOpacity
                  key={p.id}
                  style={styles.card}
                  onPress={() => setSelectedProjectId(p.id)}
                >
                  <View style={styles.cardTop}>
                    <Text style={styles.cardCode}>
                      {p.project_code} • {p.category}
                    </Text>
                    <View
                      style={[
                        styles.statusBadge,
                        p.isFlagged ? styles.statusFlagged : styles.statusNormal,
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusText,
                          p.isFlagged ? { color: '#BE123C' } : { color: '#1D4ED8' },
                        ]}
                      >
                        {p.isFlagged ? 'Red Flagged' : p.status}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.cardTitle}>{p.title}</Text>
                  <Text style={styles.cardMeta}>
                    {p.ward} • Contractor: {p.contractor_name}
                  </Text>

                  <View style={styles.budgetRow}>
                    <Text style={styles.budgetText}>
                      Spent {formatINR(p.spent_amount)} / {formatINR(p.approved_budget)} (
                      {p.budgetUsedPercent}%)
                    </Text>
                    <Text style={styles.progressPct}>{p.progress_percent}% done</Text>
                  </View>

                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${p.progress_percent}%`,
                          backgroundColor: p.isFlagged ? '#E11D48' : '#4F46E5',
                        },
                      ]}
                    />
                  </View>

                  {p.redFlags[0] && (
                    <Text style={styles.flagHint}>⚠ {p.redFlags[0].message}</Text>
                  )}

                  <View style={styles.cardFooter}>
                    <Text style={styles.footerInfo}>
                      {p.openComplaintsCount} open citizen report(s)
                    </Text>
                    <Text style={styles.viewMore}>Inspect & Report →</Text>
                  </View>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        ) : (
          <ScrollView
            contentContainerStyle={styles.scroll}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  loadData();
                }}
              />
            }
          >
            <Text style={styles.feedHeading}>Live Public Grievance Tracker</Text>
            <View style={styles.searchRow}>
              <View style={[styles.searchBox, { flex: 1 }]}>
                <Ionicons name="search" size={16} color="#94A3B8" />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Track by Complaint ID (e.g. CMP-1001)..."
                  value={complaintSearch}
                  onChangeText={setComplaintSearch}
                  autoCapitalize="characters"
                  returnKeyType="search"
                  onSubmitEditing={handleTrackComplaintById}
                />
              </View>
              <TouchableOpacity
                style={styles.trackBtn}
                onPress={handleTrackComplaintById}
              >
                <Text style={styles.trackBtnText}>Track</Text>
              </TouchableOpacity>
            </View>
            {complaints
              .filter((c) => {
                const q = complaintSearch.trim().toLowerCase();
                if (!q) return true;
                return (
                  c.complaint_code.toLowerCase().includes(q) ||
                  (c.project_code || '').toLowerCase().includes(q) ||
                  c.description.toLowerCase().includes(q)
                );
              })
              .map((c) => (
              <View key={c.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <Text style={[styles.cardCode, { color: '#E11D48' }]}>
                    {c.complaint_code} • {c.issue_type}
                  </Text>
                  <Text style={styles.complaintStatus}>{c.status}</Text>
                </View>
                <View style={styles.tagRow}>
                  {c.aiClassification && (
                    <Text style={styles.aiPill}>AI: {c.aiClassification.aiCategory}</Text>
                  )}
                  {c.isOverdue && (
                    <Text style={styles.overduePill}>{c.escalationLevel}</Text>
                  )}
                </View>
                <Text style={styles.cardTitle}>
                  {c.project_code} — {c.project_title}
                </Text>
                <Text style={styles.complaintBody}>{c.description}</Text>

                {c.photo_url && (
                  <Image source={{ uri: c.photo_url }} style={styles.complaintImg} />
                )}

                {c.nextStep && (
                  <Text style={styles.nextStepBox}>Next Step: {c.nextStep}</Text>
                )}

                {c.resolution_note && (
                  <Text style={styles.resolutionBox}>
                    Govt Action: {c.resolution_note}
                  </Text>
                )}

                <View style={styles.cardFooter}>
                  <Text style={styles.footerInfo}>
                    By {c.citizen_name}
                    {c.assigned_inspector ? ` • Inspector: ${c.assigned_inspector}` : ''}
                  </Text>
                  <TouchableOpacity
                    style={styles.upvoteBtn}
                    onPress={() => handleUpvote(c.id)}
                  >
                    <Ionicons name="thumbs-up" size={13} color="#B45309" />
                    <Text style={styles.upvoteText}>({c.upvotes})</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </ScrollView>
        )}

        {/* Bottom Tabs */}
        <View style={styles.bottomNav}>
          <TouchableOpacity style={styles.navItem} onPress={() => setTab('projects')}>
            <Ionicons
              name={tab === 'projects' ? 'business' : 'business-outline'}
              size={22}
              color={tab === 'projects' ? '#4F46E5' : '#64748B'}
            />
            <Text style={[styles.navText, tab === 'projects' && styles.navTextActive]}>
              Public Works
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.navItem} onPress={() => setTab('complaints')}>
            <Ionicons
              name={tab === 'complaints' ? 'megaphone' : 'megaphone-outline'}
              size={22}
              color={tab === 'complaints' ? '#E11D48' : '#64748B'}
            />
            <Text
              style={[styles.navText, tab === 'complaints' && { color: '#E11D48', fontWeight: '800' }]}
            >
              Citizen Reports ({complaints.length})
            </Text>
          </TouchableOpacity>
        </View>

        {/* Server URL Settings Modal */}
        <Modal visible={settingsOpen} transparent animationType="fade">
          <View style={styles.modalBackdrop}>
            <View style={styles.modalBox}>
              <Text style={styles.modalTitle}>Backend API Connection</Text>
              <Text style={styles.modalSub}>
                If running on your phone via Expo Go, enter your laptop&apos;s Wi-Fi IP (e.g.
                http://192.168.1.5:4000) or your deployed Render URL.
              </Text>
              <TextInput
                style={styles.modalInput}
                autoCapitalize="none"
                autoCorrect={false}
                value={apiInput}
                onChangeText={setApiInput}
                placeholder="http://192.168.1.5:4000"
              />
              <View style={styles.modalActions}>
                <TouchableOpacity onPress={() => setSettingsOpen(false)} style={styles.modalCancel}>
                  <Text style={{ color: '#475569', fontWeight: '700' }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setApiUrl(apiInput.trim());
                    setSettingsOpen(false);
                    setLoading(true);
                    loadData();
                  }}
                  style={styles.modalSave}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Save & Connect</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
        <QrScannerModal
          visible={qrOpen}
          onClose={() => setQrOpen(false)}
          onProjectFound={(projectId) => setSelectedProjectId(projectId)}
        />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#4F46E5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: { fontSize: 18, fontWeight: '900', color: '#0F172A' },
  brandSub: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  iconBtn: { padding: 6 },
  qrHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  qrHeaderText: { fontSize: 12, fontWeight: '800', color: '#4338CA' },
  scroll: { padding: 14, paddingBottom: 32, gap: 12 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qrActionBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#4F46E5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeLookupBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  codeLookupText: { fontSize: 12, fontWeight: '700', color: '#3730A3' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  searchInput: { flex: 1, fontSize: 13, color: '#0F172A' },
  catScroll: { flexDirection: 'row', marginVertical: 2 },
  catChip: {
    marginRight: 8,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  catChipActive: { backgroundColor: '#4F46E5', borderColor: '#4F46E5' },
  flagChipActive: { backgroundColor: '#E11D48', borderColor: '#E11D48' },
  catText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  catTextActive: { color: '#FFFFFF' },
  errorBox: {
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    padding: 12,
    borderRadius: 12,
  },
  errorText: { fontSize: 12, color: '#9F1239', fontWeight: '600' },
  errorLink: { fontSize: 12, color: '#4F46E5', fontWeight: '800', marginTop: 4 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardCode: { fontSize: 11, fontWeight: '800', color: '#4F46E5' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  statusFlagged: { backgroundColor: '#FFF1F2' },
  statusNormal: { backgroundColor: '#EFF6FF' },
  statusText: { fontSize: 11, fontWeight: '800' },
  cardTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A', marginTop: 4 },
  cardMeta: { fontSize: 12, color: '#64748B', marginTop: 2 },
  budgetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    marginBottom: 5,
  },
  budgetText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  progressPct: { fontSize: 12, fontWeight: '800', color: '#4F46E5' },
  barTrack: { height: 7, backgroundColor: '#E2E8F0', borderRadius: 6, overflow: 'hidden' },
  barFill: { height: '100%' },
  flagHint: { fontSize: 11, color: '#BE123C', fontWeight: '700', marginTop: 8 },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  footerInfo: { fontSize: 11, color: '#64748B', fontWeight: '600', flex: 1 },
  viewMore: { fontSize: 12, fontWeight: '800', color: '#4F46E5' },
  feedHeading: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginBottom: 2 },
  trackBtn: {
    backgroundColor: '#4F46E5',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    justifyContent: 'center',
  },
  trackBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  aiPill: {
    fontSize: 10,
    fontWeight: '700',
    backgroundColor: '#EEF2FF',
    color: '#3730A3',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  overduePill: {
    fontSize: 10,
    fontWeight: '800',
    backgroundColor: '#FFF1F2',
    color: '#BE123C',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  nextStepBox: {
    marginTop: 8,
    backgroundColor: '#EEF2FF',
    color: '#3730A3',
    padding: 8,
    borderRadius: 8,
    fontSize: 11,
    fontWeight: '600',
  },
  complaintStatus: {
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: '#F1F5F9',
    color: '#334155',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  complaintBody: { fontSize: 13, color: '#334155', marginTop: 6, lineHeight: 19 },
  complaintImg: { width: '100%', height: 150, borderRadius: 10, marginTop: 10 },
  resolutionBox: {
    marginTop: 8,
    backgroundColor: '#ECFDF5',
    color: '#065F46',
    padding: 8,
    borderRadius: 8,
    fontSize: 12,
    fontWeight: '600',
  },
  upvoteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  upvoteText: { fontSize: 11, fontWeight: '800', color: '#B45309' },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingVertical: 8,
  },
  navItem: { flex: 1, alignItems: 'center', gap: 2 },
  navText: { fontSize: 11, fontWeight: '600', color: '#64748B' },
  navTextActive: { color: '#4F46E5', fontWeight: '800' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalBox: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 18 },
  modalTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  modalSub: { fontSize: 12, color: '#64748B', marginTop: 6, lineHeight: 17 },
  modalInput: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 16 },
  modalCancel: { paddingHorizontal: 12, paddingVertical: 8 },
  modalSave: {
    backgroundColor: '#4F46E5',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
  },
});
