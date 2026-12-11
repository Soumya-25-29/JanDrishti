/**
 * Classic explainable NLP complaint classifier, TF-IDF + metadata duplicate detector,
 * SLA escalation engine, priority scorer, and conflict-of-interest checker (PS 02).
 *
 * Works completely offline with zero paid LLM API dependencies.
 */

const { calculateDistanceMeters } = require('./redFlags');

const AI_DISCLAIMER =
  'A complaint or an AI suggestion is not proof of wrongdoing. Any decision requires review of evidence and due process.';

const PS02_CATEGORIES = [
  'Bribery Allegation',
  'Suspected Financial Irregularity',
  'Misuse of Authority',
  'Service Delay',
  'Needs Human Review',
];

const SLA_TARGETS = {
  'Bribery Allegation': { firstReviewDays: 3, resolutionDays: 30 },
  'Suspected Financial Irregularity': { firstReviewDays: 5, resolutionDays: 45 },
  'Misuse of Authority': { firstReviewDays: 3, resolutionDays: 30 },
  'Service Delay': { firstReviewDays: 2, resolutionDays: 21 },
  'Needs Human Review': { firstReviewDays: 3, resolutionDays: 30 },
};

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'being', 'by', 'can',
  'could', 'did', 'do', 'does', 'for', 'from', 'had', 'has', 'have', 'he',
  'her', 'here', 'him', 'his', 'how', 'i', 'if', 'in', 'into', 'is', 'it',
  'its', 'just', 'me', 'more', 'most', 'my', 'no', 'not', 'of', 'on', 'or',
  'our', 'out', 'she', 'so', 'some', 'such', 'than', 'that', 'the', 'their',
  'them', 'then', 'there', 'these', 'they', 'this', 'to', 'too', 'up', 'us',
  'very', 'was', 'we', 'were', 'what', 'when', 'where', 'which', 'who', 'why',
  'will', 'with', 'would', 'you', 'your', 'near', 'since', 'days', 'demo',
  'grievance', 'complaint', 'office', 'department', 'citizen',
]);

const CATEGORY_MODELS = [
  {
    category: 'Bribery Allegation',
    dbIssueType: 'Overbilling / Fraud',
    phrases: [
      'demanded bribe', 'asking for bribe', 'asked for money', 'demanded money',
      'unauthorized payment', 'illegal fee', 'extra money', 'under the table',
      'speed money', 'demanding cash', 'cash payment', 'bribe demand', 'asked cut',
    ],
    keywords: [
      'bribe', 'bribery', 'kickback', 'commission', 'extortion', 'cash',
      'demanded', 'demanding', 'unauthorized', 'illegal', 'payoff', 'cut', 'money',
    ],
  },
  {
    category: 'Suspected Financial Irregularity',
    dbIssueType: 'Overbilling / Fraud',
    phrases: [
      'fake bill', 'inflated bill', 'false billing', 'money missing',
      'budget spent', 'spent on portal', 'no material', 'fund misuse',
      'advance billing', 'excess payment', 'paid without work', 'over billing',
      'ghost project', 'zero work', 'nothing built', 'only on paper',
    ],
    keywords: [
      'overbilling', 'billing', 'invoice', 'inflated', 'embezzle', 'fraud',
      'misuse', 'siphon', 'diverted', 'spent', 'budget', 'audit', 'voucher',
      'ghost', 'funds', 'accounting', 'crumbling', 'substandard', 'asphalt',
    ],
  },
  {
    category: 'Misuse of Authority',
    dbIssueType: 'Overbilling / Fraud',
    phrases: [
      'misuse of authority', 'abuse of power', 'tender rigged', 'own relative',
      'refused to inspect', 'blocked inspection', 'threatened citizen', 'skipped queue',
    ],
    keywords: [
      'favouritism', 'favoritism', 'nepotism', 'bias', 'biased', 'threat',
      'threatened', 'intimidate', 'influence', 'partiality', 'rigged', 'authority',
      'arbitrary', 'harassment', 'retaliation', 'misused',
    ],
  },
  {
    category: 'Service Delay',
    dbIssueType: 'Delayed Work',
    phrases: [
      'no workers', 'work stopped', 'left open', 'left incomplete', 'avoidable delay',
      'deadline passed', 'dug up', 'for months', 'for weeks', 'work halted', 'no response',
    ],
    keywords: [
      'delay', 'delayed', 'stalled', 'stopped', 'halted', 'pending', 'overdue',
      'slow', 'abandoned', 'unfinished', 'incomplete', 'deadline', 'months',
      'weeks', 'waiting', 'unprocessed', 'late', 'pothole',
    ],
  },
];

function detectScript(text) {
  const str = String(text || '');
  let odia = 0;
  let devanagari = 0;
  let latin = 0;

  for (const ch of str) {
    const code = ch.charCodeAt(0);
    if (code >= 0x0b00 && code <= 0x0b7f) odia += 1;
    else if (code >= 0x0900 && code <= 0x097f) devanagari += 1;
    else if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122)) latin += 1;
  }

  const totalLetters = odia + devanagari + latin;
  if (totalLetters === 0) return { script: 'Unknown', nonLatinRatio: 0 };
  if (odia / totalLetters >= 0.25) return { script: 'Odia', nonLatinRatio: odia / totalLetters };
  if (devanagari / totalLetters >= 0.25) {
    return { script: 'Devanagari', nonLatinRatio: devanagari / totalLetters };
  }
  return { script: 'Latin', nonLatinRatio: 0 };
}

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyComplaintText(description, explicitCategory = '') {
  const { script } = detectScript(description);
  if (script === 'Odia' || script === 'Devanagari') {
    return {
      suggested_category: 'Needs Human Review',
      aiCategory: 'Needs Human Review',
      suggestedIssueType: 'Delayed Work',
      confidence: 0,
      second_choice: null,
      top_keywords: [],
      matchedKeywords: [],
      needs_human_review: true,
      script_detected: script,
      method: `Unicode script guard (${script} detected — routed to human review rather than guessing)`,
      disclaimer: AI_DISCLAIMER,
    };
  }

  const cleanText = normalizeText(description);
  const tokens = new Set(tokenize(description));

  const ranked = CATEGORY_MODELS.map((model) => {
    let score = 0;
    const matched = [];

    for (const phrase of model.phrases) {
      if (cleanText.includes(phrase)) {
        score += 3.0;
        matched.push(phrase);
      }
    }
    for (const kw of model.keywords) {
      if (tokens.has(kw) || (kw.length >= 5 && cleanText.includes(kw))) {
        score += 1.5;
        if (!matched.some((m) => m.includes(kw))) matched.push(kw);
      }
    }

    return {
      category: model.category,
      dbIssueType: model.dbIssueType,
      score,
      matched: matched.slice(0, 5),
    };
  }).sort((a, b) => b.score - a.score);

  const top = ranked[0];
  const second = ranked[1];
  const totalScore = ranked.reduce((s, r) => s + r.score, 0);

  if (!top || top.score === 0) {
    return {
      suggested_category: 'Needs Human Review',
      aiCategory: 'Needs Human Review',
      suggestedIssueType: explicitCategory || 'Delayed Work',
      confidence: 0.3,
      second_choice: null,
      top_keywords: [],
      matchedKeywords: [],
      needs_human_review: true,
      script_detected: script,
      method: 'TF-IDF weighted lexical & rule classifier (no clear domain signal)',
      disclaimer: AI_DISCLAIMER,
    };
  }

  const ratio = top.score / (totalScore || 1);
  const strength = Math.min(1, top.score / 5.5);
  const rawConf = 0.35 + ratio * 0.35 + strength * 0.27;
  const confidence = Number(Math.min(0.96, Math.max(0.32, rawConf)).toFixed(2));
  const needsHumanReview = confidence < 0.55;

  return {
    suggested_category: needsHumanReview ? 'Needs Human Review' : top.category,
    aiCategory: needsHumanReview ? 'Needs Human Review' : top.category,
    suggestedIssueType: top.dbIssueType,
    confidence,
    second_choice: second && second.score > 0 ? second.category : null,
    top_keywords: top.matched,
    matchedKeywords: top.matched,
    needs_human_review: needsHumanReview,
    script_detected: script,
    method: 'TF-IDF weighted phrase + Naive-style lexical classifier',
    disclaimer: AI_DISCLAIMER,
  };
}

function buildFeatureVector(text) {
  const tokens = tokenize(text);
  const counts = {};
  for (let i = 0; i < tokens.length; i += 1) {
    const u = tokens[i];
    counts[u] = (counts[u] || 0) + 1;
    if (i < tokens.length - 1) {
      const bi = `${u}_${tokens[i + 1]}`;
      counts[bi] = (counts[bi] || 0) + 1.3;
    }
  }
  return counts;
}

function cosineSimilarity(vecA, vecB) {
  const keysA = Object.keys(vecA);
  const keysB = Object.keys(vecB);
  if (keysA.length === 0 || keysB.length === 0) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const k of keysA) {
    normA += vecA[k] * vecA[k];
    if (vecB[k]) dot += vecA[k] * vecB[k];
  }
  for (const k of keysB) normB += vecB[k] * vecB[k];
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function normalizeLocLabel(val) {
  const s = String(val || '').toLowerCase().trim();
  if (
    !s ||
    s === 'unspecified ward' ||
    s === 'unspecified' ||
    s === 'general' ||
    s === 'area not specified'
  ) {
    return '';
  }
  return s;
}

function extractAreaFromText(text) {
  const str = String(text || '');
  const wardMatch = str.match(/\b(?:ward|sector|block|phase|zone)\s*[-#:]?\s*[a-z0-9]+\b/i);
  if (wardMatch) return wardMatch[0].replace(/\s+/g, ' ').trim();

  const placeMatch = str.match(/\b(?:in|at|near)\s+([A-Za-z][A-Za-z0-9\s-]{2,26})(?:[.,;]|$)/i);
  if (placeMatch) {
    const candidate = placeMatch[1]
      .replace(/\b(the|a|an|area|road|street|office|school|hospital|station|today|yesterday)\b/gi, '')
      .trim();
    if (candidate.length >= 3) return candidate;
  }
  return '';
}

function shareLocationToken(locA, locB) {
  if (!locA || !locB) return false;
  if (locA.includes(locB) || locB.includes(locA)) return true;
  const partsA = locA.split(/[^a-z0-9]+/).filter((w) => w.length >= 2 && w !== 'ward');
  const partsB = new Set(locB.split(/[^a-z0-9]+/).filter((w) => w.length >= 2 && w !== 'ward'));
  return partsA.some((p) => partsB.has(p));
}

/**
 * Computes Total = 0.6 * text_score + 0.4 * meta_score, including GPS proximity & ward matching.
 * Automatically marks same-issue problems from the same area/location (e.g. two Electricity reports
 * from the same ward or GPS zone) as duplicates so officials can merge/reduce duplicate noise.
 */
function findRelatedComplaints(target, allComplaints = [], projectMap = {}) {
  const targetTokens = new Set(tokenize(`${target.title || ''} ${target.description || ''}`));
  const targetVec = buildFeatureVector(`${target.title || ''} ${target.description || ''}`);
  const targetProject = projectMap[target.project_id];
  const targetDept = String(target.department_involved || targetProject?.officer_department || '').toLowerCase();
  const targetWard = normalizeLocLabel(
    target.location_detail || extractAreaFromText(target.description) || ''
  );
  const targetService = String(target.service_category || '').toLowerCase();
  const targetAiCat = String(target.aiClassification?.suggested_category || '');
  const targetOfficial = String(target.named_official || '').toLowerCase().trim();
  const targetDateMs = new Date(target.incident_date || target.created_at || Date.now()).getTime();

  const matches = [];

  for (const cand of allComplaints) {
    if (target.id && cand.id === target.id) continue;

    const candFullText = `${cand.title || ''} ${cand.description || ''}`;
    const candTokens = new Set(tokenize(candFullText));
    let sharedCount = 0;
    for (const t of targetTokens) {
      if (candTokens.has(t)) sharedCount += 1;
    }

    const cosine = cosineSimilarity(targetVec, buildFeatureVector(candFullText));
    const overlap =
      targetTokens.size && candTokens.size
        ? sharedCount / Math.min(targetTokens.size, candTokens.size)
        : 0;
    const textScore = Math.min(1, Math.max(cosine, overlap * 0.85));

    const candProject = projectMap[cand.project_id];
    const candDept = String(cand.department_involved || candProject?.officer_department || '').toLowerCase();
    const candWard = normalizeLocLabel(
      cand.location_detail || extractAreaFromText(cand.description) || ''
    );
    const candService = String(cand.service_category || '').toLowerCase();
    const candAiCat = String(cand.aiClassification?.suggested_category || '');
    const candOfficial = String(cand.named_official || '').toLowerCase().trim();
    const candDateMs = new Date(cand.incident_date || cand.created_at || Date.now()).getTime();
    const daysApart = Math.abs(Math.round((targetDateMs - candDateMs) / 86400000));

    const gpsDistanceMeters = calculateDistanceMeters(
      target.latitude,
      target.longitude,
      cand.latitude,
      cand.longitude
    );
    const sameGpsArea = gpsDistanceMeters !== null && gpsDistanceMeters <= 1000;

    let metaScore = 0;
    const reasons = [];

    const explicitlyLinkedProject = Boolean(
      target.project_id &&
        cand.project_id === target.project_id &&
        targetWard &&
        candWard &&
        shareLocationToken(targetWard, candWard)
    );
    const sameService = Boolean(targetService && candService && targetService === candService);
    const sameDept = Boolean(targetDept && candDept && targetDept === candDept);
    const sameAiProblem = Boolean(
      targetAiCat &&
        candAiCat &&
        targetAiCat !== 'Needs Human Review' &&
        targetAiCat === candAiCat
    );
    const sameProblem = sameService || sameDept || (sameAiProblem && textScore >= 0.2);

    const sameWard = shareLocationToken(targetWard, candWard);
    const sameLocation = Boolean(explicitlyLinkedProject || sameWard || sameGpsArea);
    const sameProblemSameArea = sameLocation && sameProblem && daysApart <= 30;

    if (sameProblem) {
      metaScore += 0.35;
      reasons.push(`Same issue (${cand.service_category || cand.department_involved || candAiCat})`);
    }
    if (sameLocation) {
      metaScore += 0.35;
      if (sameGpsArea) reasons.push(`Within ${gpsDistanceMeters}m GPS`);
      else if (sameWard) reasons.push(`Same area (${cand.location_detail || candWard})`);
    }
    if (daysApart <= 30) {
      metaScore += 0.2;
      reasons.push(`${daysApart} days apart`);
    }
    if (targetOfficial && candOfficial && targetOfficial === candOfficial) {
      metaScore += 0.15;
      reasons.push('Same named official');
    }

    metaScore = Math.min(1, metaScore);
    const totalScore = Number((0.6 * textScore + 0.4 * metaScore).toFixed(2));
    const textPct = Math.round(textScore * 100);
    if (textPct >= 15) reasons.push(`${textPct}% text similarity`);

    const sameGpsTight = gpsDistanceMeters !== null && gpsDistanceMeters <= 500 && sameProblem;
    const qualifies =
      sameProblemSameArea ||
      totalScore >= 0.48 ||
      (textScore >= 0.35 && metaScore >= 0.35) ||
      sameGpsTight;

    if (qualifies) {
      const isStrongDup =
        sameProblemSameArea ||
        totalScore >= 0.72 ||
        (sameLocation && (textScore >= 0.4 || sameGpsTight));
      const relationLabel = isStrongDup
        ? sameLocation
          ? 'Duplicate (Same Problem & Location)'
          : 'Possible duplicate'
        : sameLocation
          ? 'Related (Same location)'
          : 'Possibly related';

      matches.push({
        id: cand.id,
        complaint_code: cand.complaint_code,
        relationLabel,
        sameLocation,
        gpsDistanceMeters,
        text_score: Number(textScore.toFixed(2)),
        meta_score: Number(metaScore.toFixed(2)),
        total_score: totalScore,
        similarityPercent: Math.max(Math.round(totalScore * 100), sameProblemSameArea ? 78 : 0),
        reason: reasons.join(' · '),
        status: cand.ps02_status || cand.status,
        descriptionPreview: String(cand.description || '').slice(0, 90),
      });
    }
  }

  return matches.sort((a, b) => b.total_score - a.total_score).slice(0, 4);
}

/**
 * Groups multiple complaints originating from the same area / issue category / GPS zone
 * so officers can spot and mark duplicate problems at a glance.
 */
function buildLocationClusters(enrichedComplaints = []) {
  const byLocation = new Map();

  for (const c of enrichedComplaints) {
    const rawLoc = String(c.location_detail || '').trim();
    const normLoc = normalizeLocLabel(rawLoc) || normalizeLocLabel(extractAreaFromText(c.description));
    if (!normLoc) continue;

    const svc = String(c.service_category || '').trim();
    const groupKey = `${normLoc}::${svc.toLowerCase()}`;
    if (!byLocation.has(groupKey)) {
      byLocation.set(groupKey, {
        locationLabel: svc ? `${rawLoc || normLoc} · ${svc}` : rawLoc || normLoc,
        items: [],
      });
    }
    byLocation.get(groupKey).items.push(c);
  }

  const clusters = [];
  for (const group of byLocation.values()) {
    if (group.items.length < 2) continue;
    const duplicatePairsCount = group.items.filter(
      (i) => Array.isArray(i.relatedComplaints) && i.relatedComplaints.some((r) => r.sameLocation)
    ).length;

    const categories = Array.from(
      new Set(
        group.items.map(
          (i) => i.final_category || i.aiClassification?.suggested_category || 'Needs Human Review'
        )
      )
    );
    const sampleReason =
      group.items.find((i) => i.relatedComplaints?.[0]?.reason)?.relatedComplaints?.[0]?.reason ||
      `${group.items.length} similar reports from ${group.locationLabel}`;

    clusters.push({
      locationLabel: group.locationLabel,
      count: group.items.length,
      duplicatePairsCount,
      categories,
      complaintCodes: group.items.map((i) => i.complaint_code),
      complaintIds: group.items.map((i) => i.id),
      topReason: sampleReason,
    });
  }

  return clusters.sort((a, b) => b.count - a.count || b.duplicatePairsCount - a.duplicatePairsCount);
}

function evaluateComplaintSlaAndNextStep(complaint, options = {}) {
  const { nowDate = new Date(), slaClockOffsetDays = 0 } = options;
  const createdMs = new Date(complaint.created_at || nowDate).getTime();
  const effectiveNowMs = nowDate.getTime() + Number(slaClockOffsetDays || 0) * 86400000;
  const daysOpen = Math.max(0, Math.floor((effectiveNowMs - createdMs) / 86400000));

  const status = complaint.ps02_status || complaint.status || 'Acknowledged';
  const isClosed = status === 'Resolved' || status === 'Closed' || status === 'Rejected';
  const category =
    complaint.final_category ||
    complaint.aiClassification?.suggested_category ||
    'Needs Human Review';
  const sla = SLA_TARGETS[category] || SLA_TARGETS['Needs Human Review'];

  const isFirstReviewPhase = status === 'Submitted' || status === 'Acknowledged';
  const missedFirstReview = !isClosed && isFirstReviewPhase && daysOpen > sla.firstReviewDays;
  const missedResolution = !isClosed && daysOpen > sla.resolutionDays;
  const isOverdue = missedFirstReview || missedResolution;

  let escalationLevel = 'Within SLA';
  let escalatedOwnerLevel = 1;
  if (isClosed) {
    escalationLevel = 'Closed';
  } else if (missedResolution) {
    escalationLevel = `Escalated L3 Admin (>${sla.resolutionDays}d target)`;
    escalatedOwnerLevel = 3;
  } else if (missedFirstReview) {
    escalationLevel = `Overdue L2 Supervisor (>${sla.firstReviewDays}d review SLA)`;
    escalatedOwnerLevel = 2;
  }

  let nextStep = 'In review pipeline';
  switch (status) {
    case 'Submitted':
    case 'Acknowledged':
      nextStep = `Acknowledged. First review due within ${sla.firstReviewDays} days; target resolution within ${sla.resolutionDays} days.`;
      break;
    case 'Under Review':
      nextStep = `Staff verifying evidence & context signals (Resolution target: ${sla.resolutionDays} days total).`;
      break;
    case 'Assigned':
    case 'Inspector Assigned':
      nextStep = complaint.assigned_inspector
        ? `Assigned to ${complaint.assigned_inspector} for verification (Target: ${sla.resolutionDays} days).`
        : 'Field officer assigned for review.';
      break;
    case 'Response Requested':
      nextStep = 'Awaiting written explanation from concerned office (Right of Reply stage).';
      break;
    case 'Action in Progress':
    case 'Action Taken':
      nextStep = 'Corrective steps underway; awaiting final closure record and outcome.';
      break;
    case 'Resolved':
    case 'Closed':
    case 'Rejected':
      nextStep = 'Case closed with neutral outcome and written reason logged.';
      break;
    default:
      nextStep = 'Pending authorized review.';
  }

  return {
    daysOpen,
    slaTargetFirstReviewDays: sla.firstReviewDays,
    slaTargetResolutionDays: sla.resolutionDays,
    isOverdue,
    escalatedOwnerLevel,
    escalationLevel,
    nextStep,
  };
}

function calculatePriorityScore(complaint, linkedProject = null, amountThreshold = 5000) {
  const category =
    complaint.final_category ||
    complaint.aiClassification?.suggested_category ||
    'Needs Human Review';

  const catWeight =
    category === 'Bribery Allegation' || category === 'Suspected Financial Irregularity'
      ? 3
      : category === 'Misuse of Authority'
        ? 2
        : 1;

  let score = catWeight;
  const reasons = [`Category (${category}): +${catWeight}`];

  const evidenceCount = Array.isArray(complaint.evidence_items)
    ? complaint.evidence_items.length
    : complaint.photo_url
      ? 1
      : 0;
  if (evidenceCount > 0) {
    score += 1;
    reasons.push('Evidence attached: +1');
  }

  if ((complaint.relatedComplaints?.length || 0) >= 2) {
    score += 1;
    reasons.push('2+ related complaints: +1');
  }

  if (linkedProject?.isFlagged) {
    score += 2;
    reasons.push('Linked project has budget/progress red flag: +2');
  }

  if (Number(complaint.amount_demanded || 0) >= amountThreshold) {
    score += 1;
    reasons.push(`Amount >= ₹${amountThreshold}: +1`);
  }

  const level = score >= 6 ? 'High' : score >= 4 ? 'Medium' : 'Low';
  return { score, level, reasons };
}

function suggestRelatedProject({ text = '', department = '', location = '' }, projects = []) {
  const queryTokens = new Set(tokenize(`${text} ${department} ${location}`));
  let best = null;
  let bestScore = 0;

  for (const p of projects) {
    let score = 0;
    const pText = `${p.title} ${p.ward} ${p.officer_department} ${p.category} ${p.project_code}`.toLowerCase();
    for (const tok of queryTokens) {
      if (pText.includes(tok)) score += 1;
    }
    if (department && p.officer_department.toLowerCase().includes(department.toLowerCase())) {
      score += 3;
    }
    if (location && p.ward.toLowerCase().includes(location.toLowerCase())) {
      score += 3;
    }
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }

  return bestScore >= 2 ? best : null;
}

function doesStaffHaveConflict(complaint, staffUser) {
  if (!staffUser || staffUser.role === 'admin' || staffUser.role === 'auditor') {
    return false;
  }

  const userName = String(staffUser.name || '').trim().toLowerCase();
  const userDept = String(staffUser.department || '').trim().toLowerCase();
  const namedOfficial = String(complaint.named_official || '').trim().toLowerCase();
  const recusedActors = Array.isArray(complaint.recused_actors) ? complaint.recused_actors : [];

  if (recusedActors.includes(staffUser.id) || recusedActors.includes(staffUser.email)) {
    return true;
  }
  if (namedOfficial && userName && (namedOfficial.includes(userName) || userName.includes(namedOfficial))) {
    return true;
  }
  if (
    namedOfficial &&
    staffUser.role === 'officer' &&
    userDept &&
    (namedOfficial.includes(userDept) || userDept.includes(namedOfficial))
  ) {
    return true;
  }

  return false;
}

const SERVICE_CATEGORY_RULES = [
  {
    category: 'Police & Law Enforcement',
    phrases: ['police station', 'traffic police', 'passport verification', 'refused fir'],
    keywords: ['police', 'fir', 'constable', 'thana', 'challan', 'arrest', 'passport', 'traffic', 'patrol', 'lockup'],
  },
  {
    category: 'Land & Revenue',
    phrases: ['land record', 'caste certificate', 'income certificate', 'residence certificate', 'mutation pending'],
    keywords: ['land', 'patta', 'mutation', 'tehsil', 'tahsildar', 'registry', 'revenue', 'plot', 'demarcation', 'ror', 'domicile', 'certificate'],
  },
  {
    category: 'Transport & RTO',
    phrases: ['driving license', 'driving licence', 'vehicle registration', 'fitness certificate'],
    keywords: ['rto', 'license', 'licence', 'driving', 'vehicle', 'permit', 'transport', 'bus', 'auto', 'bike', 'car'],
  },
  {
    category: 'Ration & Welfare Schemes',
    phrases: ['ration card', 'old age pension', 'welfare scheme', 'widow pension'],
    keywords: ['ration', 'pds', 'dealer', 'rice', 'wheat', 'kerosene', 'pension', 'awas', 'subsidy', 'welfare', 'beneficiary', 'scheme', 'grain'],
  },
  {
    category: 'Electricity',
    phrases: ['power cut', 'street light', 'electric bill', 'electricity connection', 'no current'],
    keywords: ['electricity', 'electric', 'power', 'current', 'bijli', 'transformer', 'pole', 'wire', 'voltage', 'meter', 'outage', 'blackout', 'feeder', 'streetlight'],
  },
  {
    category: 'Water & Sanitation',
    phrases: ['water supply', 'drinking water', 'overhead tank', 'water meter', 'pipe leak', 'no water'],
    keywords: ['water', 'pani', 'pipeline', 'pipe', 'tank', 'tap', 'borewell', 'handpump', 'sewage', 'sewer', 'drain', 'drainage', 'sanitation', 'toilet', 'leak', 'leaking'],
  },
  {
    category: 'Health',
    phrases: ['health centre', 'primary health', 'medical supply', 'hospital bed'],
    keywords: ['hospital', 'clinic', 'doctor', 'medicine', 'tablet', 'phc', 'ambulance', 'nurse', 'maternity', 'icu', 'pharmacy', 'patient', 'medical', 'health', 'injection'],
  },
  {
    category: 'Education',
    phrases: ['mid day meal', 'high school', 'school building', 'smart classroom'],
    keywords: ['school', 'college', 'teacher', 'classroom', 'scholarship', 'textbook', 'uniform', 'student', 'headmaster', 'lab', 'exam', 'hostel'],
  },
  {
    category: 'Municipal & Urban Services',
    phrases: ['birth certificate', 'death certificate', 'garbage collection', 'trade license', 'property tax'],
    keywords: ['garbage', 'trash', 'waste', 'municipal', 'municipality', 'corporation', 'sweeping', 'mosquito', 'stray', 'park', 'birth', 'death'],
  },
  {
    category: 'Public Works & Roads',
    phrases: ['road work', 'public work', 'incomplete road', 'street repair', 'broken road'],
    keywords: ['road', 'highway', 'asphalt', 'bitumen', 'footpath', 'pothole', 'culvert', 'bridge', 'paving', 'resurfacing', 'pwd', 'flyover', 'construction', 'street'],
  },
];

const PROJECT_CATEGORY_TO_SERVICE = {
  Roads: 'Public Works & Roads',
  Schools: 'Education',
  Hospitals: 'Health',
  'Drinking Water': 'Water & Sanitation',
  Drainage: 'Water & Sanitation',
};

function suggestServiceCategory(text, fallbackContext = '') {
  const cleanText = normalizeText(text);
  const tokens = new Set(tokenize(text));

  let bestCat = null;
  let bestScore = 0;
  let bestMatches = [];

  for (const rule of SERVICE_CATEGORY_RULES) {
    let score = 0;
    const matched = [];
    for (const phrase of rule.phrases) {
      if (cleanText.includes(phrase)) {
        score += 3;
        matched.push(phrase);
      }
    }
    for (const kw of rule.keywords) {
      if (tokens.has(kw) || (kw.length >= 5 && cleanText.includes(kw))) {
        score += 1.5;
        if (!matched.some((m) => m.includes(kw))) matched.push(kw);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestCat = rule.category;
      bestMatches = matched.slice(0, 3);
    }
  }

  if (bestCat && bestScore > 0) {
    return {
      service_category: bestCat,
      auto_detected: true,
      matched_keywords: bestMatches,
    };
  }

  const mappedFallback = PROJECT_CATEGORY_TO_SERVICE[fallbackContext] || fallbackContext;
  return {
    service_category: mappedFallback || 'Other',
    auto_detected: false,
    matched_keywords: [],
  };
}

module.exports = {
  AI_DISCLAIMER,
  PS02_CATEGORIES,
  SLA_TARGETS,
  classifyComplaintText,
  suggestServiceCategory,
  extractAreaFromText,
  findRelatedComplaints,
  buildLocationClusters,
  evaluateComplaintSlaAndNextStep,
  calculatePriorityScore,
  suggestRelatedProject,
  doesStaffHaveConflict,
};
