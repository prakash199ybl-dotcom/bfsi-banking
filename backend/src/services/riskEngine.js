const WEIGHTS = {
  unknownDevice: 40,
  ipChange: 30,
  unusualHour: 15,
  failedAttemptStep: 10,
  failedAttemptMax: 30,
};

function isUnusualHour(date = new Date()) {
  const hour = date.getHours();
  return hour >= 0 && hour < 5;
}

function decide(score) {
  if (score <= 30) return 'allow';
  if (score <= 60) return 'otp';
  return 'otp_alert';
}

function scoreLogin({ deviceKnown, ipChanged, failedAttempts = 0, date = new Date() }) {
  const reasons = [];
  let score = 0;

  if (!deviceKnown) {
    score += WEIGHTS.unknownDevice;
    reasons.push({ code: 'unknown_device', label: 'Unrecognised device', points: WEIGHTS.unknownDevice });
  }
  if (ipChanged) {
    score += WEIGHTS.ipChange;
    reasons.push({ code: 'ip_change', label: 'New IP or location', points: WEIGHTS.ipChange });
  }
  if (isUnusualHour(date)) {
    score += WEIGHTS.unusualHour;
    reasons.push({ code: 'unusual_hour', label: 'Unusual login hour', points: WEIGHTS.unusualHour });
  }

  const failedPoints = Math.min(failedAttempts * WEIGHTS.failedAttemptStep, WEIGHTS.failedAttemptMax);
  if (failedPoints > 0) {
    score += failedPoints;
    reasons.push({
      code: 'failed_attempts',
      label: `${failedAttempts} recent failed attempt(s)`,
      points: failedPoints,
    });
  }

  const capped = Math.min(score, 100);
  return { score: capped, reasons, level: decide(capped) };
}

module.exports = { scoreLogin, decide, isUnusualHour, WEIGHTS };
