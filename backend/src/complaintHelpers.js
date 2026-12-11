const {
  classifyComplaintText,
  findRelatedComplaints,
  evaluateComplaintSlaAndNextStep,
} = require('./nlp');

/**
 * Loads submission metadata from audit_logs, computes NLP category,
 * duplicate/related complaint matches, SLA overdue flags, and enforces
 * public privacy masking without altering existing DB schema.
 */
function enrichComplaintsList(complaints = [], projects = [], auditLogs = [], options = {}) {
  const { isPublicView = false } = options;
  const projectMap = Object.fromEntries(projects.map((p) => [p.id, p]));

  const submissionMetaByComplaintId = {};
  for (const log of auditLogs) {
    if (
      log.entity_type === 'complaint' &&
      log.action === 'COMPLAINT_SUBMITTED' &&
      log.entity_id &&
      !submissionMetaByComplaintId[log.entity_id]
    ) {
      submissionMetaByComplaintId[log.entity_id] = log.details || {};
    }
  }

  const withAi = complaints.map((c) => {
    const meta = submissionMetaByComplaintId[c.id] || {};
    const aiClassification =
      meta.ai_classification || classifyComplaintText(c.description, c.issue_type);
    const confidentialityMode =
      meta.confidentiality_mode ||
      (c.citizen_name === 'Anonymous Citizen'
        ? 'anonymous'
        : c.citizen_name === 'Confidential Reporter'
          ? 'restricted'
          : 'standard');

    return {
      ...c,
      project_title: projectMap[c.project_id]?.title || 'Unknown Project',
      project_code: projectMap[c.project_id]?.project_code || '',
      project_ward: projectMap[c.project_id]?.ward || '',
      project_category: projectMap[c.project_id]?.category || '',
      aiClassification,
      incident_date: meta.incident_date || (c.created_at ? String(c.created_at).slice(0, 10) : null),
      contact_preference: meta.contact_preference || (c.citizen_phone ? 'Phone Update' : 'Portal Only'),
      confidentiality_mode: confidentialityMode,
      evidence_validation: meta.evidence_validation || (c.photo_url ? 'Verified image attachment' : null),
    };
  });

  return withAi.map((c) => {
    const relatedComplaints = findRelatedComplaints(c, withAi, projectMap);
    const sla = evaluateComplaintSlaAndNextStep(c);

    let safeCitizenName = c.citizen_name;
    let safeCitizenPhone = c.citizen_phone;

    if (isPublicView) {
      safeCitizenPhone = null;
      if (c.confidentiality_mode === 'restricted' || c.citizen_name === 'Confidential Reporter') {
        safeCitizenName = 'Confidential Reporter (Identity Protected)';
      }
    }

    return {
      ...c,
      citizen_name: safeCitizenName,
      citizen_phone: safeCitizenPhone,
      relatedComplaints,
      ...sla,
    };
  });
}

module.exports = {
  enrichComplaintsList,
};
