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
import ReportModal from './src/components/ReportModal';

const CATEGORIES = ['All', 'Roads', 'Schools', 'Hospitals', 'Drinking Water', 'Drainage'];
const TRACK_STAGES = [
  'Acknowledged',
  'Under Review',
  'Assigned',
  'Response Requested',
  'Action in Progress',
  'Resolved',
];

export default function App() {
  const [tab, setTab] = useState<'projects' | 'complaints'>('projects');
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [directReportOpen, setDirectReportOpen] = useState(false);

  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [flaggedOnly, setFlaggedOnly] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [apiInput, setApiInput] = useState(getApiUrl());
  const [qrOpen, setQrOpen] = useState(false);
  const [lookingUpCode, setLookingUpCode] = useState(false);

  // Complaint ID tracker state
  const [trackCode, setTrackCode] = useState('');
  const [recentCodes, setRecentCodes] = useState<string[]>([]);
  const [tracking, setTracking] = useState(false);
  const [trackRefreshing, setTrackRefreshing] = useState(false);
  const [trackedComplaint, setTrackedComplaint] = useState<Complaint | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replying, setReplying] = useState(false);

  const registerSubmittedCode = (code: string) => {
    setRecentCodes((prev) => [code, ...prev.filter((c) => c !== code)].slice(0, 5));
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
        `No project matched code "${code}". Check the code (e.g., JD-2026-001) or filter below.`
      );
    } finally {
      setLookingUpCode(false);
    }
  };

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const pRes = await mobileApi.getProjects({ category, search, flaggedOnly });
      setProjects(pRes.projects);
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

  const handleTrackByCode = useCallback(
    async (overrideCode?: string, silent = false) => {
      const code = (overrideCode ?? trackCode).trim();
      if (!code) {
        if (!silent) {
          Alert.alert('Missing Complaint ID', 'Enter your Complaint ID (e.g., JD-2026-XXXXXX).');
        }
        return;
      }
      if (!silent) setTracking(true);
      try {
        const res = await mobileApi.trackComplaintByCode(code);
        setTrackedComplaint(res.complaint);
        registerSubmittedCode(res.complaint.complaint_code);
      } catch (err) {
        if (!silent) {
          setTrackedComplaint(null);
          Alert.alert(
            'Not Found',
            err instanceof Error ? err.message : 'No complaint found for that ID.'
          );
        }
      } finally {
        setTracking(false);
        setTrackRefreshing(false);
      }
    },
    [trackCode]
  );

  // Live auto-refresh tracked complaint every 12s while citizen views Track Status
  useEffect(() => {
    if (tab !== 'complaints' || !trackedComplaint?.complaint_code) return undefined;
    handleTrackByCode(trackedComplaint.complaint_code, true);
    const id = setInterval(() => {
      handleTrackByCode(trackedComplaint.complaint_code, true);
    }, 12000);
    return () => clearInterval(id);
  }, [tab, trackedComplaint?.complaint_code, handleTrackByCode]);

  const handleSendReply = async () => {
    if (!trackedComplaint || !replyText.trim()) return;
    setReplying(true);
    try {
      await mobileApi.sendFollowUp(
        trackedComplaint.id,
        replyText.trim(),
        trackedComplaint.complaint_code
      );
      setReplyText('');
      await handleTrackByCode(trackedComplaint.complaint_code);
    } catch (err) {
      Alert.alert('Reply failed', err instanceof Error ? err.message : 'Unable to send reply');
    } finally {
      setReplying(false);
    }
  };

  if (selectedProjectId) {
    return (
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <ProjectDetailView
          projectId={selectedProjectId}
          onBack={() => setSelectedProjectId(null)}
          onGlobalRefresh={(receipt) => {
            loadData();
            if (receipt) {
              registerSubmittedCode(receipt.complaint_code);
              setTrackCode(receipt.complaint_code);
              setSelectedProjectId(null);
              setTab('complaints');
              handleTrackByCode(receipt.complaint_code);
            }
          }}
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
              <Text style={styles.brandSub}>Citizen Grievance &amp; Accountability App</Text>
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
            {/* Standalone Submit a Complaint Card */}
            <TouchableOpacity
              style={styles.submitHeroCard}
              onPress={() => setDirectReportOpen(true)}
              activeOpacity={0.85}
            >
              <View style={styles.submitHeroIconBox}>
                <Ionicons name="document-text-outline" size={22} color="#4F46E5" />
              </View>
              <Text style={styles.submitHeroTitle}>Submit a Complaint</Text>
              <Text style={styles.submitHeroDesc}>
                Report bribery, service delays, or any civic problem directly—AI auto-assigns the category. Choose Anonymous, Confidential, or Identified.
              </Text>
              <View style={styles.submitHeroCtaRow}>
                <Text style={styles.submitHeroCta}>Report a Problem</Text>
                <Ionicons name="chevron-forward" size={15} color="#4338CA" />
              </View>
            </TouchableOpacity>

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
                    if (/^jd-/i.test(search.trim())) handleOpenByCode();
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
                    : `Open directly by Code "${search.trim().toUpperCase()}"`}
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
                  Review Signals Only
                </Text>
              </TouchableOpacity>
            </ScrollView>

            {error && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
                <TouchableOpacity onPress={() => setSettingsOpen(true)}>
                  <Text style={styles.errorLink}>Tap ⚙️ to verify API URL</Text>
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
                        {p.isFlagged ? 'Review Signal' : p.status}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.cardTitle}>{p.title}</Text>
                  <Text style={styles.cardMeta}>
                    {p.ward} • {p.officer_department}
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
                    <Text style={styles.flagHint}>Signal for review: {p.redFlags[0].message}</Text>
                  )}

                  <View style={styles.cardFooter}>
                    <Text style={styles.footerInfo}>
                      {p.openComplaintsCount} open grievance(s) (anonymized)
                    </Text>
                    <Text style={styles.viewMore}>Inspect &amp; Report →</Text>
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
                refreshing={trackRefreshing}
                onRefresh={() => {
                  if (trackedComplaint?.complaint_code || trackCode.trim()) {
                    setTrackRefreshing(true);
                    handleTrackByCode(trackedComplaint?.complaint_code || trackCode.trim(), true);
                  }
                }}
              />
            }
          >
            <Text style={styles.feedHeading}>Track Complaint Progress</Text>
            <Text style={styles.trackSub}>
              Live updates from government officers sync here automatically. Enter your Complaint ID (e.g., JD-2026-XXXXXX) or tap a recent ID.
            </Text>

            <View style={styles.card}>
              <Text style={styles.inputLabel}>Complaint ID</Text>
              <TextInput
                style={styles.trackInput}
                placeholder="JD-2026-XXXXXX"
                value={trackCode}
                onChangeText={setTrackCode}
                autoCapitalize="characters"
              />
              {recentCodes.length > 0 && (
                <View style={styles.recentChipsRow}>
                  {recentCodes.map((code) => (
                    <TouchableOpacity
                      key={code}
                      style={styles.recentChip}
                      onPress={() => {
                        setTrackCode(code);
                        handleTrackByCode(code);
                      }}
                    >
                      <Text style={styles.recentChipText}>{code}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
              <TouchableOpacity
                style={[styles.trackBtnFull, tracking && { opacity: 0.6 }]}
                onPress={() => handleTrackByCode()}
                disabled={tracking}
              >
                <Text style={styles.trackBtnText}>
                  {tracking ? 'Checking Status...' : 'Track Progress'}
                </Text>
              </TouchableOpacity>
            </View>

            {trackedComplaint && (
              <View style={styles.card}>
                <View style={styles.cardTop}>
                  <Text style={[styles.cardCode, { color: '#4F46E5' }]}>
                    {trackedComplaint.complaint_code}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.complaintStatus}>{trackedComplaint.status}</Text>
                    <TouchableOpacity
                      onPress={() => handleTrackByCode(trackedComplaint.complaint_code, false)}
                      style={styles.refreshMiniBtn}
                    >
                      <Ionicons name="refresh" size={14} color="#4F46E5" />
                    </TouchableOpacity>
                  </View>
                </View>
                <Text style={styles.cardTitle}>{trackedComplaint.title}</Text>
                <Text style={styles.cardMeta}>
                  Service: {trackedComplaint.service_category || trackedComplaint.issue_type}
                  {trackedComplaint.final_category
                    ? ` • Category: ${trackedComplaint.final_category}`
                    : ' • Pending officer review'}
                </Text>
                {trackedComplaint.assigned_inspector ? (
                  <Text style={styles.assignedLine}>
                    Assigned Official: {trackedComplaint.assigned_inspector}
                  </Text>
                ) : null}

                {/* Visual Progress Timeline */}
                <View style={styles.timelineWrap}>
                  {TRACK_STAGES.map((st, idx) => {
                    const activeIdx = TRACK_STAGES.indexOf(trackedComplaint.status);
                    const reached = activeIdx >= idx || trackedComplaint.status === 'Closed';
                    return (
                      <View key={st} style={styles.timelineCol}>
                        <View
                          style={[
                            styles.timelineBar,
                            { backgroundColor: reached ? '#4F46E5' : '#E2E8F0' },
                          ]}
                        />
                        <Text
                          style={[
                            styles.timelineText,
                            reached && { color: '#312E81', fontWeight: '800' },
                          ]}
                          numberOfLines={1}
                        >
                          {st.replace('Response Requested', 'Reply').replace('Action in Progress', 'Action')}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                {trackedComplaint.isOverdue && (
                  <Text style={styles.overduePill}>{trackedComplaint.escalationLevel}</Text>
                )}
                <Text style={styles.nextStepBox}>Next Step: {trackedComplaint.nextStep}</Text>

                {trackedComplaint.resolution_note ? (
                  <Text style={styles.actionNoteBox}>
                    Govt Officer Update: {trackedComplaint.resolution_note}
                  </Text>
                ) : null}

                {trackedComplaint.office_response ? (
                  <Text style={styles.officeBox}>
                    Office Reply: {trackedComplaint.office_response}
                  </Text>
                ) : null}

                {trackedComplaint.outcome ? (
                  <Text style={styles.resolutionBox}>
                    Final Outcome: {trackedComplaint.outcome} — {trackedComplaint.outcome_reason}
                  </Text>
                ) : null}

                {trackedComplaint.resolution_photo_url ? (
                  <Image
                    source={{ uri: trackedComplaint.resolution_photo_url }}
                    style={styles.proofImg}
                  />
                ) : null}

                <View style={styles.replyWrap}>
                  <Text style={styles.inputLabel}>Messages with Reviewing Officer</Text>
                  {(trackedComplaint.follow_ups || []).map((m) => (
                    <Text key={m.id} style={styles.followItem}>
                      <Text style={{ fontWeight: '800' }}>{m.senderName}: </Text>
                      {m.message}
                    </Text>
                  ))}
                  <View style={styles.searchRow}>
                    <TextInput
                      style={[styles.trackInput, { flex: 1, marginTop: 0 }]}
                      placeholder="Reply to officer question..."
                      value={replyText}
                      onChangeText={setReplyText}
                    />
                    <TouchableOpacity
                      style={styles.replyBtn}
                      onPress={handleSendReply}
                      disabled={replying}
                    >
                      <Text style={styles.trackBtnText}>Send</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            )}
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
          <TouchableOpacity style={styles.navItem} onPress={() => setDirectReportOpen(true)}>
            <Ionicons name="add-circle" size={24} color="#E11D48" />
            <Text style={[styles.navText, { color: '#E11D48', fontWeight: '800' }]}>
              Report Issue
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.navItem} onPress={() => setTab('complaints')}>
            <Ionicons
              name={tab === 'complaints' ? 'search' : 'search-outline'}
              size={22}
              color={tab === 'complaints' ? '#047857' : '#64748B'}
            />
            <Text
              style={[styles.navText, tab === 'complaints' && { color: '#047857', fontWeight: '800' }]}
            >
              Track Status
            </Text>
          </TouchableOpacity>
        </View>

        {/* Server URL Settings Modal */}
        <Modal visible={settingsOpen} transparent animationType="fade">
          <View style={styles.modalBackdrop}>
            <View style={styles.modalBox}>
              <Text style={styles.modalTitle}>Backend API Connection</Text>
              <Text style={styles.modalSub}>
                Defaults to your Render cloud backend. Only change for local LAN testing.
              </Text>
              <TextInput
                style={styles.modalInput}
                autoCapitalize="none"
                autoCorrect={false}
                value={apiInput}
                onChangeText={setApiInput}
                placeholder="https://jandrishti-api-3dph.onrender.com"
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
                  <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Save &amp; Connect</Text>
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

        <ReportModal
          visible={directReportOpen}
          projects={projects}
          onClose={() => setDirectReportOpen(false)}
          onSubmitted={(receipt) => {
            loadData();
            if (receipt) {
              registerSubmittedCode(receipt.complaint_code);
              setTrackCode(receipt.complaint_code);
              setTab('complaints');
              handleTrackByCode(receipt.complaint_code);
            }
          }}
        />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F8FAFC' },
  submitHeroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#C7D2FE',
  },
  submitHeroIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitHeroTitle: {
    marginTop: 12,
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
  },
  submitHeroDesc: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 18,
    color: '#475569',
  },
  submitHeroCtaRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  submitHeroCta: {
    fontSize: 13,
    fontWeight: '800',
    color: '#4338CA',
  },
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
  feedHeading: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  trackSub: { fontSize: 12, color: '#64748B', lineHeight: 17 },
  inputLabel: { fontSize: 11, fontWeight: '700', color: '#475569', marginTop: 8 },
  trackInput: {
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    backgroundColor: '#F8FAFC',
  },
  trackBtnFull: {
    marginTop: 14,
    backgroundColor: '#4F46E5',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  trackBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  dueProcessBanner: {
    backgroundColor: '#F1F5F9',
    color: '#334155',
    fontSize: 11,
    fontWeight: '700',
    padding: 8,
    borderRadius: 8,
    marginBottom: 8,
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
  overduePill: {
    alignSelf: 'flex-start',
    marginTop: 6,
    fontSize: 10,
    fontWeight: '800',
    backgroundColor: '#FFF1F2',
    color: '#BE123C',
    paddingHorizontal: 8,
    paddingVertical: 3,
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
  officeBox: {
    marginTop: 8,
    backgroundColor: '#FAF5FF',
    color: '#581C87',
    padding: 8,
    borderRadius: 8,
    fontSize: 11,
    fontWeight: '600',
  },
  resolutionBox: {
    marginTop: 8,
    backgroundColor: '#ECFDF5',
    color: '#065F46',
    padding: 8,
    borderRadius: 8,
    fontSize: 12,
    fontWeight: '600',
  },
  recentChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  recentChip: {
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  recentChipText: { fontSize: 11, fontWeight: '800', color: '#4338CA' },
  refreshMiniBtn: {
    padding: 5,
    borderRadius: 8,
    backgroundColor: '#EEF2FF',
  },
  assignedLine: { fontSize: 12, fontWeight: '700', color: '#0F172A', marginTop: 4 },
  timelineWrap: { flexDirection: 'row', gap: 4, marginTop: 12, marginBottom: 4 },
  timelineCol: { flex: 1, alignItems: 'center', gap: 3 },
  timelineBar: { width: '100%', height: 6, borderRadius: 4 },
  timelineText: { fontSize: 9, color: '#64748B', fontWeight: '600' },
  actionNoteBox: {
    marginTop: 8,
    backgroundColor: '#EFF6FF',
    color: '#1E3A8A',
    padding: 9,
    borderRadius: 8,
    fontSize: 12,
    fontWeight: '700',
  },
  proofImg: { width: '100%', height: 160, borderRadius: 10, marginTop: 10 },
  replyWrap: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#F1F5F9', gap: 6 },
  followItem: { fontSize: 12, color: '#334155', backgroundColor: '#F8FAFC', padding: 8, borderRadius: 8 },
  replyBtn: { backgroundColor: '#4F46E5', paddingHorizontal: 14, paddingVertical: 11, borderRadius: 10 },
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
