const {
  classifyComplaintText,
  findRelatedComplaints,
  evaluateComplaintSlaAndNextStep,
  calculatePriorityScore,
} = require('./nlp');
const { evaluateProjectRedFlags } = require('./redFlags');
const { maskPiiText, detectPiiPatterns } = require('./security');

const DB_ISSUE_BY_PS02 = {
  'Overbilling / Fraud': 'Overbilling / Fraud',
  'Poor Quality': 'Poor Quality',
  'Incomplete Work': 'Incomplete Work',
  'Delayed Work': 'Delayed Work',
  'Ghost Project': 'Ghost Project',
  'Public Works & Roads': 'Poor Quality',
  'Electricity': 'Delayed Work',
  'Water & Sanitation': 'Delayed Work',
  'Municipal & Urban Services': 'Delayed Work',
  'Land & Revenue': 'Overbilling / Fraud',
  'Police & Law Enforcement': 'Overbilling / Fraud',
  'Transport & RTO': 'Overbilling / Fraud',
  'Education': 'Delayed Work',
  'Health': 'Delayed Work',
  'Ration & Welfare Schemes': 'Overbilling / Fraud',
  'Other': 'Delayed Work',
};

const DB_STATUS_BY_PS02 = {
  Submitted: 'Submitted',
  Acknowledged: 'Submitted',
  'Under Review': 'Under Review',
  Assigned: 'Inspector Assigned',
  'Inspector Assigned': 'Inspector Assigned',
  'Response Requested': 'Under Review',
  'Action in Progress': 'Action Taken',
  'Action Taken': 'Action Taken',
  Resolved: 'Resolved',
  Closed: 'Rejected',
  Rejected: 'Rejected',
};

function mapServiceCategoryToDb(serviceCategory, aiSuggestedIssueType) {
  if (DB_ISSUE_BY_PS02[serviceCategory]) return DB_ISSUE_BY_PS02[serviceCategory];
  if (DB_ISSUE_BY_PS02[aiSuggestedIssueType]) return DB_ISSUE_BY_PS02[aiSuggestedIssueType];
  return 'Delayed Work';
}

function mapPs02StatusToDb(ps02Status) {
  return DB_STATUS_BY_PS02[ps02Status] || 'Submitted';
}

function reconstructAuditStateByComplaint(auditLogs = []) {
  // Process chronologically so later events cleanly overlay earlier ones
  const ordered = [...auditLogs].sort((a, b) => (a.created_at > b.created_at ? 1 : -1));
  const stateMap = {};

  const ensure = (id) => {
    if (!stateMap[id]) {
      stateMap[id] = {
        meta: {},
        duplicateReviews: {},
        followUps: [],
        recusedActors: [],
        recusalApplied: false,
        recusalReason: null,
        aiReview: null,
        ps02Status: null,
        officeResponse: null,
        outcome: null,
        outcomeReason: null,
        manualPriority: null,
        priorityOverrideReason: null,
      };
    }
    return stateMap[id];
  };

  for (const log of ordered) {
    if (log.entity_type !== 'complaint' || !log.entity_id) continue;
    const d = log.details || {};
    const st = ensure(log.entity_id);

    if (log.action === 'COMPLAINT_SUBMITTED') {
      st.meta = { ...st.meta, ...d };
      if (d.ps02_status) st.ps02Status = d.ps02_status;
      if (d.recusal_applied) {
        st.recusalApplied = true;
        st.recusalReason = d.recusal_reason || 'Department/official conflict detected';
      }
    } else if (log.action === 'COMPLAINT_UPDATED') {
      if (d.ps02_status) st.ps02Status = d.ps02_status;
      if (d.office_response !== undefined) st.officeResponse = d.office_response;
      if (d.outcome !== undefined) st.outcome = d.outcome;
      if (d.outcome_reason !== undefined) st.outcomeReason = d.outcome_reason;
      if (d.manual_priority) {
        st.manualPriority = d.manual_priority;
        st.priorityOverrideReason = d.priority_override_reason || null;
      }
    } else if (log.action === 'AI_CONFIRMED' || log.action === 'AI_OVERRIDDEN') {
      st.aiReview = {
        final_category: d.final_category,
        confirmed_by: log.actor,
        confirmed_at: log.created_at,
        overridden: log.action === 'AI_OVERRIDDEN',
        override_reason: d.override_reason || null,
      };
    } else if (log.action === 'DUPLICATE_REVIEWED' && d.related_id) {
      st.duplicateReviews[d.related_id] = {
        status: d.decision,
        reviewed_by: log.actor,
        reviewed_at: log.created_at,
      };
    } else if (log.action === 'COMPLAINT_RECUSED') {
      st.recusalApplied = true;
      st.recusalReason = d.reason || 'Conflict of interest declared';
      if (d.recused_actor_id && !st.recusedActors.includes(d.recused_actor_id)) {
        st.recusedActors.push(d.recused_actor_id);
      }
      if (d.ps02_status) st.ps02Status = d.ps02_status;
    } else if (log.action === 'COMPLAINT_FOLLOWUP') {
      st.followUps.push({
        id: log.id,
        senderRole: d.sender_role || 'citizen',
        senderName: d.sender_role === 'citizen' ? 'Complainant' : log.actor,
        message: d.message,
        created_at: log.created_at,
      });
    }
  }

  return stateMap;
}

function enrichComplaintsList(complaints = [], projects = [], auditLogs = [], options = {}) {
  const {
    viewerMode = 'staff', // 'staff' | 'citizen_track'
    slaClockOffsetDays = 0,
    amountThreshold = 5000,
    includeRawPiiForComplaintId = null,
  } = options;

  const auditByProject = {};
  for (const c of complaints) {
    if (!auditByProject[c.project_id]) auditByProject[c.project_id] = [];
    auditByProject[c.project_id].push(c);
  }

  const enrichedProjects = projects.map((p) => ({
    ...p,
    ...evaluateProjectRedFlags(p, auditByProject[p.id] || []),
  }));
  const projectMap = Object.fromEntries(enrichedProjects.map((p) => [p.id, p]));
  const stateByComplaint = reconstructAuditStateByComplaint(auditLogs);

  const hydrated = complaints.map((c) => {
    const st = stateByComplaint[c.id] || reconstructAuditStateByComplaint([])['__empty__'];
    const meta = st?.meta || {};
    const proj = projectMap[c.project_id];

    const aiClassification =
      meta.ai_classification || classifyComplaintText(c.description, c.issue_type);
    const confidentialityMode =
      meta.confidentiality_mode ||
      (c.citizen_name === 'Anonymous Citizen'
        ? 'anonymous'
        : c.citizen_name === 'Confidential Reporter'
          ? 'confidential'
          : 'identified');

    const ps02Status =
      st?.ps02Status ||
      (c.status === 'Submitted'
        ? 'Acknowledged'
        : c.status === 'Inspector Assigned'
          ? 'Assigned'
          : c.status === 'Action Taken'
            ? 'Action in Progress'
            : c.status === 'Rejected'
              ? 'Closed'
              : c.status);

    const evidenceItems = Array.isArray(meta.evidence_items)
      ? meta.evidence_items
      : c.photo_url
        ? [{ id: 'ev-1', url: c.photo_url, sha256: meta.evidence_sha256 || null, mime: 'image/jpeg', size: null }]
        : [];

    return {
      ...c,
      title: meta.title || `${c.issue_type} — ${proj?.title || 'Civic Service'}`,
      ps02_status: ps02Status,
      service_category: meta.service_category || proj?.category || c.issue_type,
      department_involved: meta.department_involved || proj?.officer_department || 'Municipal Office',
      location_detail: meta.location_detail || proj?.ward || 'Unspecified Ward',
      named_official: meta.named_official || '',
      amount_demanded: meta.amount_demanded ? Number(meta.amount_demanded) : 0,
      incident_date: meta.incident_date || (c.created_at ? String(c.created_at).slice(0, 10) : null),
      contact_preference: meta.contact_preference || (c.citizen_phone ? 'SMS' : 'Portal Only'),
      confidentiality_mode: confidentialityMode,
      tracking_key_hash: meta.tracking_key_hash || null,
      tracking_key_salt: meta.tracking_key_salt || null,
      evidence_items: evidenceItems,
      project_title: proj?.title || 'General Public Service',
      project_code: proj?.project_code || '',
      project_ward: proj?.ward || '',
      project_category: proj?.category || '',
      aiClassification,
      final_category: st?.aiReview?.final_category || null,
      confirmed_by: st?.aiReview?.confirmed_by || null,
      confirmed_at: st?.aiReview?.confirmed_at || null,
      overridden: st?.aiReview?.overridden || false,
      override_reason: st?.aiReview?.override_reason || null,
      recusalApplied: Boolean(st?.recusalApplied),
      recusalReason: st?.recusalReason || null,
      recused_actors: st?.recusedActors || [],
      office_response: st?.officeResponse || null,
      outcome: st?.outcome || null,
      outcome_reason: st?.outcomeReason || null,
      follow_ups: st?.followUps || [],
      _dupReviews: st?.duplicateReviews || {},
      _manualPriority: st?.manualPriority || null,
      _priorityOverrideReason: st?.priorityOverrideReason || null,
    };
  });

  // Compute linked 30d/90d context counts per project
  const nowMs = Date.now() + Number(slaClockOffsetDays || 0) * 86400000;
  const projectCounts = {};
  for (const c of hydrated) {
    if (!c.project_id) continue;
    if (!projectCounts[c.project_id]) projectCounts[c.project_id] = { d30: 0, d90: 0 };
    const ageDays = (nowMs - new Date(c.created_at || nowMs).getTime()) / 86400000;
    if (ageDays <= 30) projectCounts[c.project_id].d30 += 1;
    if (ageDays <= 90) projectCounts[c.project_id].d90 += 1;
  }

  return hydrated.map((c) => {
    const rawMatches = findRelatedComplaints(c, hydrated, projectMap);
    const relatedComplaints = rawMatches.map((m) => ({
      ...m,
      reviewStatus: c._dupReviews[m.id]?.status || 'suggested',
      reviewedBy: c._dupReviews[m.id]?.reviewed_by || null,
    }));

    const proj = projectMap[c.project_id] || null;
    const priorityCalc = calculatePriorityScore(
      { ...c, relatedComplaints },
      proj,
      amountThreshold
    );
    const priority = c._manualPriority
      ? {
          score: priorityCalc.score,
          level: c._manualPriority,
          reasons: [...priorityCalc.reasons, `Staff override: ${c._priorityOverrideReason || 'Manual'}`],
          overridden: true,
        }
      : { ...priorityCalc, overridden: false };

    const sla = evaluateComplaintSlaAndNextStep(c, { slaClockOffsetDays });

    const piiDetectedInText = detectPiiPatterns(c.description);
    const shouldKeepRawPii = includeRawPiiForComplaintId === c.id;

    let safeCitizenName = c.citizen_name;
    let safeCitizenPhone = c.citizen_phone;
    let safeDescription = c.description;

    // Protect identity & PII
    if (viewerMode === 'citizen_track') {
      safeCitizenPhone = null;
      if (c.confidentiality_mode === 'anonymous') safeCitizenName = 'Anonymous Citizen';
      else if (c.confidentiality_mode === 'confidential') safeCitizenName = 'Confidential Reporter (Identity Protected)';
      if (!shouldKeepRawPii) safeDescription = maskPiiText(c.description);
    } else {
      // Staff default masking unless revealed with typed reason
      if (c.confidentiality_mode === 'confidential' && !shouldKeepRawPii) {
        safeCitizenName = 'Identity withheld (Confidential)';
        safeCitizenPhone = null;
      } else if (c.confidentiality_mode === 'anonymous') {
        safeCitizenName = 'Anonymous Citizen';
        safeCitizenPhone = null;
      } else if (!shouldKeepRawPii) {
        safeCitizenPhone = c.citizen_phone ? '[REDACTED-PHONE — Reveal with Reason]' : null;
      }
      if (!shouldKeepRawPii) {
        safeDescription = maskPiiText(c.description);
      }
    }

    const contextSignals = proj
      ? {
          project_code: proj.project_code,
          project_title: proj.title,
          approved_budget: Number(proj.approved_budget),
          spent_amount: Number(proj.spent_amount),
          budgetUsedPercent: proj.budgetUsedPercent,
          progress_percent: Number(proj.progress_percent),
          redFlags: proj.redFlags || [],
          isFlagged: Boolean(proj.isFlagged),
          linkedComplaints30d: projectCounts[proj.id]?.d30 || 0,
          linkedComplaints90d: projectCounts[proj.id]?.d90 || 0,
          disclaimer: 'Signals for review, not findings.',
        }
      : null;

    const distanceMeters =
      c.distance_from_site_meters !== null && c.distance_from_site_meters !== undefined
        ? Number(c.distance_from_site_meters)
        : null;
    const sameLocDup = relatedComplaints.some((r) => r.sameLocation && r.total_score >= 0.65);
    const sameLocCount = relatedComplaints.filter((r) => r.sameLocation).length;

    let credibilitySignal = {
      status: 'Standard Review',
      label: 'Standard report queued for review',
      isSuspicious: false,
      badgeTone: 'neutral',
    };
    if (distanceMeters !== null && distanceMeters > 2000) {
      credibilitySignal = {
        status: 'Off-Site GPS Risk',
        label: `Off-site GPS (${(distanceMeters / 1000).toFixed(1)} km from site) — check authenticity`,
        isSuspicious: true,
        badgeTone: 'rose',
      };
    } else if (sameLocDup) {
      credibilitySignal = {
        status: 'Same-Location Duplicate',
        label: `Matches ${sameLocCount} same-location report(s) — link duplicate to prevent double counting`,
        isSuspicious: true,
        badgeTone: 'amber',
      };
    } else if (c.description.trim().length < 15 && c.evidence_items.length === 0) {
      credibilitySignal = {
        status: 'Low Detail / Verify',
        label: 'Very brief text with no evidence attached — request clarification',
        isSuspicious: true,
        badgeTone: 'amber',
      };
    } else if (
      (distanceMeters !== null && distanceMeters <= 1000) ||
      c.evidence_items.length > 0
    ) {
      credibilitySignal = {
        status: 'Verified Context',
        label:
          distanceMeters !== null && distanceMeters <= 1000
            ? `GPS verified near site (${distanceMeters}m)${c.evidence_items.length ? ' + evidence' : ''}`
            : 'Supporting evidence file attached',
        isSuspicious: false,
        badgeTone: 'emerald',
      };
    }

    const cleanRecord = {
      id: c.id,
      complaint_code: c.complaint_code,
      project_id: c.project_id,
      project_title: c.project_title,
      project_code: c.project_code,
      project_ward: c.project_ward,
      title: c.title,
      citizen_name: safeCitizenName,
      citizen_phone: safeCitizenPhone,
      issue_type: c.issue_type,
      service_category: c.service_category,
      department_involved: c.department_involved,
      location_detail: c.location_detail,
      named_official: viewerMode === 'citizen_track' ? '' : c.named_official,
      amount_demanded: c.amount_demanded,
      incident_date: c.incident_date,
      contact_preference: c.contact_preference,
      confidentiality_mode: c.confidentiality_mode,
      description: safeDescription,
      hasMaskedPii: piiDetectedInText.length > 0 || Boolean(c.citizen_phone),
      piiRevealed: shouldKeepRawPii,
      photo_url: c.photo_url,
      evidence_items: c.evidence_items,
      distance_from_site_meters: c.distance_from_site_meters,
      upvotes: c.upvotes,
      status: c.ps02_status,
      assigned_inspector: c.assigned_inspector,
      office_response: c.office_response,
      outcome: c.outcome,
      outcome_reason: c.outcome_reason,
      resolution_note: c.resolution_note,
      resolution_photo_url: c.resolution_photo_url,
      follow_ups: c.follow_ups,
      created_at: c.created_at,
      updated_at: c.updated_at,
      final_category: c.final_category,
      confirmed_by: c.confirmed_by,
      confirmed_at: c.confirmed_at,
      overridden: c.overridden,
      override_reason: c.override_reason,
      // IMPORTANT PS02 Rule 2.4: Citizens never see raw AI label or other citizens' complaints
      aiClassification: viewerMode === 'citizen_track' ? null : c.aiClassification,
      relatedComplaints: viewerMode === 'citizen_track' ? [] : relatedComplaints,
      credibilitySignal: viewerMode === 'citizen_track' ? null : credibilitySignal,
      priority: viewerMode === 'citizen_track' ? null : priority,
      recusalApplied: c.recusalApplied,
      recusalReason: c.recusalReason,
      recused_actors: c.recused_actors,
      contextSignals,
      ...sla,
    };

    return cleanRecord;
  });
}

module.exports = {
  mapServiceCategoryToDb,
  mapPs02StatusToDb,
  reconstructAuditStateByComplaint,
  enrichComplaintsList,
};
