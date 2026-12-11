import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatINR, mobileApi } from '../api';
import type { Complaint, Expense, Milestone, Project } from '../types';
import ReportModal from './ReportModal';

interface Props {
  projectId: string;
  onBack: () => void;
  onGlobalRefresh: () => void;
}

export default function ProjectDetailView({ projectId, onBack, onGlobalRefresh }: Props) {
  const [project, setProject] = useState<Project | null>(null);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [reportOpen, setReportOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await mobileApi.getProjectDetail(projectId);
      setProject(data.project);
      setMilestones(data.milestones);
      setExpenses(data.expenses);
      setComplaints(data.complaints);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleUpvote = async (complaintId: string) => {
    await mobileApi.upvoteComplaint(complaintId);
    load();
  };

  if (loading || !project) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#4F46E5" />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#F8FAFC' }}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.code}>
            {project.project_code} • {project.category}
          </Text>
          <Text style={styles.topTitle} numberOfLines={1}>
            {project.title}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {project.redFlags.length > 0 && (
          <View style={styles.flagBox}>
            <View style={styles.flagHeader}>
              <Ionicons name="warning" size={18} color="#BE123C" />
              <Text style={styles.flagTitle}>Transparency Red Flag</Text>
            </View>
            {project.redFlags.map((f) => (
              <Text key={f.code} style={styles.flagItem}>
                • {f.message}
              </Text>
            ))}
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Budget vs. Work Progress</Text>
          <View style={styles.statRow}>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Approved Budget</Text>
              <Text style={styles.statVal}>{formatINR(project.approved_budget)}</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Reported Spent</Text>
              <Text style={[styles.statVal, { color: '#4F46E5' }]}>
                {formatINR(project.spent_amount)} ({project.budgetUsedPercent}%)
              </Text>
            </View>
          </View>

          <Text style={styles.progressLabel}>
            Physical Work Completed: {project.progress_percent}%
          </Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${project.progress_percent}%` }]} />
          </View>

          <Text style={styles.desc}>{project.description}</Text>

          <View style={styles.metaList}>
            <Text style={styles.metaLine}>
              <Text style={styles.metaKey}>Location: </Text>
              {project.ward}, {project.city}
            </Text>
            <Text style={styles.metaLine}>
              <Text style={styles.metaKey}>Contractor: </Text>
              {project.contractor_name}
            </Text>
            <Text style={styles.metaLine}>
              <Text style={styles.metaKey}>Responsible Officer: </Text>
              {project.officer_name} ({project.officer_department})
            </Text>
            <Text style={styles.metaLine}>
              <Text style={styles.metaKey}>Deadline: </Text>
              {project.expected_end_date} (Status: {project.status})
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Reported Expenses ({expenses.length})</Text>
          {expenses.length === 0 ? (
            <Text style={styles.muted}>No expenses recorded yet.</Text>
          ) : (
            expenses.map((e) => (
              <View key={e.id} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{e.title}</Text>
                  <Text style={styles.rowSub}>
                    {e.bill_reference} • {e.expense_date}
                  </Text>
                </View>
                <Text style={styles.rowAmount}>{formatINR(e.amount)}</Text>
              </View>
            ))
          )}
        </View>

        {milestones.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Milestones ({milestones.length})</Text>
            {milestones.map((m) => (
              <View key={m.id} style={styles.listRow}>
                <Text style={[styles.rowTitle, { flex: 1 }]}>{m.title}</Text>
                <Text style={styles.badge}>{m.status}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Citizen Complaints ({complaints.length})</Text>
          {complaints.length === 0 ? (
            <Text style={styles.muted}>No complaints filed yet. Notice an issue? Report below.</Text>
          ) : (
            complaints.map((c) => (
              <View key={c.id} style={styles.complaintItem}>
                <View style={styles.complaintHead}>
                  <Text style={styles.complaintCode}>
                    {c.complaint_code} • {c.issue_type}
                  </Text>
                  <Text style={styles.statusPill}>{c.status}</Text>
                </View>
                {c.aiClassification && (
                  <Text style={styles.aiTag}>
                    AI Triage: {c.aiClassification.aiCategory} • {c.escalationLevel || 'Within SLA'}
                  </Text>
                )}
                <Text style={styles.complaintDesc}>{c.description}</Text>
                {c.photo_url && (
                  <Image source={{ uri: c.photo_url }} style={styles.evidenceImg} />
                )}
                {c.nextStep && (
                  <Text style={styles.nextStepNote}>Next Step: {c.nextStep}</Text>
                )}
                {c.resolution_note && (
                  <Text style={styles.resolutionNote}>
                    Govt Response: {c.resolution_note}
                  </Text>
                )}
                <View style={styles.complaintFoot}>
                  <Text style={styles.rowSub}>By {c.citizen_name}</Text>
                  <TouchableOpacity
                    style={styles.upvoteBtn}
                    onPress={() => handleUpvote(c.id)}
                  >
                    <Ionicons name="thumbs-up" size={13} color="#B45309" />
                    <Text style={styles.upvoteText}>Confirm ({c.upvotes})</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      <View style={styles.bottomCta}>
        <TouchableOpacity style={styles.reportCtaBtn} onPress={() => setReportOpen(true)}>
          <Ionicons name="megaphone" size={18} color="#FFFFFF" />
          <Text style={styles.reportCtaText}>Report Fraud / Poor Work</Text>
        </TouchableOpacity>
      </View>

      <ReportModal
        visible={reportOpen}
        project={project}
        onClose={() => setReportOpen(false)}
        onSubmitted={() => {
          load();
          onGlobalRefresh();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 48,
    paddingBottom: 12,
    paddingHorizontal: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backBtn: { padding: 6 },
  code: { fontSize: 11, fontWeight: '700', color: '#4F46E5' },
  topTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  scroll: { padding: 14, paddingBottom: 96, gap: 12 },
  flagBox: {
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    borderRadius: 12,
    padding: 12,
  },
  flagHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  flagTitle: { fontSize: 13, fontWeight: '800', color: '#9F1239' },
  flagItem: { fontSize: 12, color: '#BE123C', marginTop: 2 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginBottom: 10 },
  statRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  statBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 10,
  },
  statLabel: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  statVal: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginTop: 2 },
  progressLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6 },
  progressTrack: {
    height: 8,
    backgroundColor: '#E2E8F0',
    borderRadius: 6,
    overflow: 'hidden',
    marginBottom: 12,
  },
  progressFill: { height: '100%', backgroundColor: '#4F46E5' },
  desc: { fontSize: 13, color: '#334155', lineHeight: 19, marginBottom: 10 },
  metaList: { gap: 4, borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 10 },
  metaLine: { fontSize: 12, color: '#475569' },
  metaKey: { fontWeight: '700', color: '#0F172A' },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  rowTitle: { fontSize: 13, fontWeight: '700', color: '#1E293B' },
  rowSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  rowAmount: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  badge: { fontSize: 11, fontWeight: '700', color: '#4F46E5' },
  muted: { fontSize: 12, color: '#64748B' },
  complaintItem: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
    marginTop: 8,
  },
  complaintHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  complaintCode: { fontSize: 12, fontWeight: '800', color: '#E11D48' },
  statusPill: {
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: '#F1F5F9',
    color: '#334155',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  complaintDesc: { fontSize: 13, color: '#334155', marginTop: 4 },
  aiTag: { fontSize: 11, fontWeight: '700', color: '#4338CA', marginTop: 3 },
  nextStepNote: {
    marginTop: 6,
    backgroundColor: '#EEF2FF',
    color: '#3730A3',
    fontSize: 11,
    padding: 7,
    borderRadius: 8,
    fontWeight: '600',
  },
  evidenceImg: { width: '100%', height: 150, borderRadius: 10, marginTop: 8 },
  resolutionNote: {
    marginTop: 8,
    backgroundColor: '#ECFDF5',
    color: '#065F46',
    fontSize: 12,
    padding: 8,
    borderRadius: 8,
    fontWeight: '600',
  },
  complaintFoot: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  upvoteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
  },
  upvoteText: { fontSize: 11, fontWeight: '700', color: '#B45309' },
  bottomCta: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  reportCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#E11D48',
    paddingVertical: 14,
    borderRadius: 12,
  },
  reportCtaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
