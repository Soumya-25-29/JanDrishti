/**
 * Automated transparency & anti-corruption red-flag rules and geo helpers.
 */

function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
  if (
    lat1 === null || lat1 === undefined ||
    lon1 === null || lon1 === undefined ||
    lat2 === null || lat2 === undefined ||
    lon2 === null || lon2 === undefined
  ) {
    return null;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000; // Earth radius in meters
  const dLat = toRad(Number(lat2) - Number(lat1));
  const dLon = toRad(Number(lon2) - Number(lon1));
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(Number(lat1))) *
      Math.cos(toRad(Number(lat2))) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

function evaluateProjectRedFlags(project, complaints = []) {
  const flags = [];
  const approved = Number(project.approved_budget) || 1;
  const spent = Number(project.spent_amount) || 0;
  const progress = Number(project.progress_percent) || 0;
  const budgetUsedPercent = Math.round((spent / approved) * 100);

  if (spent > approved) {
    flags.push({
      code: 'BUDGET_OVERRUN',
      severity: 'high',
      message: `Spent (${budgetUsedPercent}%) exceeds approved budget`,
    });
  } else if (budgetUsedPercent >= 75 && progress <= 40) {
    flags.push({
      code: 'BUDGET_PROGRESS_MISMATCH',
      severity: 'high',
      message: `${budgetUsedPercent}% budget spent with only ${progress}% physical work done`,
    });
  }

  const today = new Date().toISOString().slice(0, 10);
  if (project.expected_end_date && project.expected_end_date < today && project.status !== 'Completed') {
    flags.push({
      code: 'TIMELINE_OVERDUE',
      severity: 'medium',
      message: `Deadline (${project.expected_end_date}) passed while work is ${progress}% complete`,
    });
  }

  const openComplaints = complaints.filter((c) => c.status !== 'Resolved' && c.status !== 'Rejected');
  const totalUpvotes = openComplaints.reduce((sum, c) => sum + (Number(c.upvotes) || 1), 0);
  if (openComplaints.length >= 2 || totalUpvotes >= 25) {
    flags.push({
      code: 'HIGH_CITIZEN_ALERTS',
      severity: 'high',
      message: `${openComplaints.length} open citizen reports (${totalUpvotes} local confirmations)`,
    });
  }

  return {
    budgetUsedPercent,
    openComplaintsCount: openComplaints.length,
    totalComplaintsCount: complaints.length,
    redFlags: flags,
    isFlagged: flags.length > 0 || project.status === 'Flagged',
  };
}

module.exports = {
  calculateDistanceMeters,
  evaluateProjectRedFlags,
};
