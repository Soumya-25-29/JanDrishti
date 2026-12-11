/**
 * Lightweight, explainable NLP text classification, duplicate/related
 * complaint detection, and SLA escalation helpers for JanDrishti (PS 02).
 *
 * NOTE: AI classifications and similarity matches are strictly indicators to
 * assist authorized staff triage — never treated as proof of wrongdoing.
 */

const AI_DISCLAIMER =
  'AI suggestion is an indicator for human review only, not proof of wrongdoing.';

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'being', 'by', 'can',
  'could', 'did', 'do', 'does', 'for', 'from', 'had', 'has', 'have', 'he',
  'her', 'here', 'him', 'his', 'how', 'i', 'if', 'in', 'into', 'is', 'it',
  'its', 'just', 'me', 'more', 'most', 'my', 'no', 'not', 'of', 'on', 'or',
  'our', 'out', 'she', 'so', 'some', 'such', 'than', 'that', 'the', 'their',
  'them', 'then', 'there', 'these', 'they', 'this', 'to', 'too', 'up', 'us',
  'very', 'was', 'we', 'were', 'what', 'when', 'where', 'which', 'who', 'why',
  'will', 'with', 'would', 'you', 'your', 'near', 'since', 'days', 'work',
  'project', 'road', 'ward', 'area',
]);

const CATEGORY_RULES = [
  {
    aiCategory: 'Bribery Allegation',
    dbIssueType: 'Overbilling / Fraud',
    priority: 'High',
    phrases: [
      'demanded bribe', 'asking for bribe', 'demanded money', 'asked for money',
      'unauthorized payment', 'illegal fee', 'extra money', 'under the table',
      'pay cash', 'speed money', 'demanding cash', 'bribe demand',
    ],
    keywords: [
      'bribe', 'bribery', 'kickback', 'commission', 'extortion', 'cash',
      'demanded', 'demanding', 'unauthorized', 'illegal', 'cut', 'payoff',
    ],
  },
  {
    aiCategory: 'Suspected Financial Irregularity',
    dbIssueType: 'Overbilling / Fraud',
    priority: 'High',
    phrases: [
      'fake bill', 'inflated bill', 'false billing', 'money missing',
      'budget spent', 'spent on portal', 'no material', 'fund misuse',
      'advance billing', 'excess payment', 'paid without work', 'over billing',
    ],
    keywords: [
      'overbilling', 'billing', 'invoice', 'inflated', 'embezzle', 'fraud',
      'misuse', 'siphon', 'diverted', 'spent', 'budget', 'utilization', 'audit',
    ],
  },
  {
    aiCategory: 'Misuse of Authority',
    dbIssueType: 'Overbilling / Fraud',
    priority: 'High',
    phrases: [
      'misuse of authority', 'abuse of power', 'tender rigged', 'own relative',
      'refused to inspect', 'blocked inspection', 'threatened citizen',
    ],
    keywords: [
      'favouritism', 'favoritism', 'nepotism', 'bias', 'biased', 'threat',
      'threatened', 'intimidate', 'influence', 'partiality', 'rigged', 'corrupt',
      'authority', 'officer',
    ],
  },
  {
    aiCategory: 'Ghost Project',
    dbIssueType: 'Ghost Project',
    priority: 'High',
    phrases: [
      'zero work', 'nothing built', 'never started', 'only on paper',
      'no construction', 'no site', 'empty plot', 'non existent',
    ],
    keywords: ['ghost', 'fake', 'nonexistent', 'unstarted', 'signboard', 'zero'],
  },
  {
    aiCategory: 'Service Delay',
    dbIssueType: 'Delayed Work',
    priority: 'Medium',
    phrases: [
      'no workers', 'work stopped', 'left open', 'left incomplete',
      'deadline passed', 'dug up', 'for months', 'for weeks', 'work halted',
    ],
    keywords: [
      'delay', 'delayed', 'stalled', 'stopped', 'halted', 'pending', 'overdue',
      'slow', 'abandoned', 'unfinished', 'incomplete', 'deadline', 'months',
      'weeks', 'waiting',
    ],
  },
  {
    aiCategory: 'Poor Quality',
    dbIssueType: 'Poor Quality',
    priority: 'Medium',
    phrases: [
      'already crumbling', 'coming loose', 'no roller', 'substandard material',
      'poor quality', 'water logging', 'breaking apart', 'falling apart',
    ],
    keywords: [
      'crumbling', 'crack', 'cracks', 'pothole', 'potholes', 'leak', 'leakage',
      'broken', 'substandard', 'gravel', 'asphalt', 'waterlogging', 'collapse',
      'unsafe', 'damaged', 'quality', 'defective', 'thin',
    ],
  },
];

const FALLBACK_BY_ISSUE_TYPE = {
  'Overbilling / Fraud': { aiCategory: 'Suspected Financial Irregularity', priority: 'High' },
  'Delayed Work': { aiCategory: 'Service Delay', priority: 'Medium' },
  'Incomplete Work': { aiCategory: 'Service Delay', priority: 'Medium' },
  'Poor Quality': { aiCategory: 'Poor Quality', priority: 'Medium' },
  'Ghost Project': { aiCategory: 'Ghost Project', priority: 'High' },
};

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

function classifyComplaintText(description, explicitIssueType = '') {
  const cleanText = normalizeText(description);
  const tokens = new Set(tokenize(description));

  let bestRule = null;
  let bestScore = 0;
  let bestMatches = [];
  let secondScore = 0;

  for (const rule of CATEGORY_RULES) {
    let score = 0;
    const matches = [];

    for (const phrase of rule.phrases) {
      if (cleanText.includes(phrase)) {
        score += 3;
        matches.push(phrase);
      }
    }

    for (const kw of rule.keywords) {
      if (tokens.has(kw) || (kw.length >= 5 && cleanText.includes(kw))) {
        score += 1.5;
        if (!matches.some((m) => m.includes(kw))) {
          matches.push(kw);
        }
      }
    }

    if (score > bestScore) {
      secondScore = bestScore;
      bestScore = score;
      bestRule = rule;
      bestMatches = matches;
    } else if (score > secondScore) {
      secondScore = score;
    }
  }

  if (!bestRule || bestScore === 0) {
    const fallback = FALLBACK_BY_ISSUE_TYPE[explicitIssueType] || {
      aiCategory: 'Service Delay',
      priority: 'Normal',
    };
    return {
      aiCategory: fallback.aiCategory,
      suggestedIssueType: explicitIssueType || 'Delayed Work',
      priority: fallback.priority,
      confidence: 0.35,
      matchedKeywords: [],
      method: 'Rule-assisted fallback (low lexical signal)',
      disclaimer: AI_DISCLAIMER,
    };
  }

  const margin = Math.max(0, bestScore - secondScore);
  const confidence = Number(
    Math.min(0.96, 0.52 + bestScore * 0.06 + margin * 0.04).toFixed(2)
  );

  return {
    aiCategory: bestRule.aiCategory,
    suggestedIssueType: bestRule.dbIssueType,
    priority: bestRule.priority,
    confidence,
    matchedKeywords: bestMatches.slice(0, 4),
    method: 'NLP weighted phrase & lexical classifier',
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
      counts[bi] = (counts[bi] || 0) + 1.4;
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
  for (const k of keysB) {
    normB += vecB[k] * vecB[k];
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function findRelatedComplaints(target, allComplaints = [], projectMap = {}) {
  const targetTokens = new Set(tokenize(target.description));
  const targetVec = buildFeatureVector(target.description);
  const targetProject = projectMap[target.project_id];
  const targetAi = target.aiCategory || classifyComplaintText(target.description, target.issue_type).aiCategory;
  const matches = [];

  for (const cand of allComplaints) {
    if (target.id && cand.id === target.id) continue;

    const candTokens = new Set(tokenize(cand.description));
    let sharedCount = 0;
    for (const t of targetTokens) {
      if (candTokens.has(t)) sharedCount += 1;
    }

    const cosine = cosineSimilarity(targetVec, buildFeatureVector(cand.description));
    const overlapRatio =
      targetTokens.size && candTokens.size
        ? sharedCount / Math.min(targetTokens.size, candTokens.size)
        : 0;
    const textSim = Math.max(cosine, overlapRatio * 0.75);

    const sameProject = Boolean(target.project_id && cand.project_id === target.project_id);
    const candProject = projectMap[cand.project_id];
    const sameWard = Boolean(
      targetProject?.ward && candProject?.ward && targetProject.ward === candProject.ward
    );
    const sameIssue = Boolean(
      (target.issue_type && cand.issue_type === target.issue_type) ||
      (cand.aiClassification?.aiCategory && cand.aiClassification.aiCategory === targetAi)
    );

    let metaBoost = 0;
    const reasons = [];
    if (sameProject) {
      metaBoost += 0.25;
      reasons.push('Same project');
    } else if (sameWard) {
      metaBoost += 0.12;
      reasons.push('Same ward');
    }
    if (sameIssue) {
      metaBoost += 0.12;
      reasons.push('Same category');
    }
    if (textSim >= 0.2 || sharedCount >= 2) {
      reasons.push('Similar wording');
    }

    const combined = Math.min(0.99, textSim * 0.7 + metaBoost);

    // Require genuine similarity so distinct issues on the same project stay separate
    const qualifies =
      textSim >= 0.22 ||
      (sameProject && sharedCount >= 2) ||
      (sameProject && sameIssue && textSim >= 0.08) ||
      combined >= 0.42;

    if (qualifies && combined >= 0.32) {
      matches.push({
        id: cand.id,
        complaint_code: cand.complaint_code,
        issue_type: cand.issue_type,
        status: cand.status,
        similarityPercent: Math.round(combined * 100),
        reason: reasons.join(' • ') || 'Text & metadata match',
        descriptionPreview: String(cand.description || '').slice(0, 90),
      });
    }
  }

  return matches.sort((a, b) => b.similarityPercent - a.similarityPercent).slice(0, 3);
}

function evaluateComplaintSlaAndNextStep(complaint, nowDate = new Date()) {
  const createdMs = new Date(complaint.created_at || nowDate).getTime();
  const daysOpen = Math.max(0, Math.floor((nowDate.getTime() - createdMs) / 86400000));
  const isClosed = complaint.status === 'Resolved' || complaint.status === 'Rejected';
  const isOverdue = !isClosed && daysOpen > 7;

  let escalationLevel = 'Within SLA';
  if (isClosed) {
    escalationLevel = 'Closed';
  } else if (daysOpen >= 14) {
    escalationLevel = 'Level 2 Escalation (>14d)';
  } else if (daysOpen > 7) {
    escalationLevel = 'Level 1 Overdue (>7d)';
  }

  let nextStep = 'Pending review';
  switch (complaint.status) {
    case 'Submitted':
      nextStep = 'Queued for nodal officer triage & duplicate check (Target SLA: 48 hrs)';
      break;
    case 'Under Review':
      nextStep = 'Authorized officer verifying uploaded proof & project billing records';
      break;
    case 'Inspector Assigned':
      nextStep = complaint.assigned_inspector
        ? `Field site inspection assigned to ${complaint.assigned_inspector}`
        : 'Field inspection scheduled';
      break;
    case 'Action Taken':
      nextStep = 'Corrective order issued; awaiting final repair proof & citizen closure';
      break;
    case 'Resolved':
      nextStep = 'Resolved with official action record in audit log';
      break;
    case 'Rejected':
      nextStep = 'Closed after officer verification / duplicate consolidation';
      break;
    default:
      nextStep = 'In review pipeline';
  }

  return {
    daysOpen,
    isOverdue,
    escalationLevel,
    nextStep,
  };
}

module.exports = {
  AI_DISCLAIMER,
  classifyComplaintText,
  findRelatedComplaints,
  evaluateComplaintSlaAndNextStep,
};
