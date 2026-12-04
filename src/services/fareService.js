/**
 * Formats an amount in the ride's currency (default INR).
 */
export function formatCurrency(amount, currency = 'INR') {
  const safeAmount = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: safeAmount % 1 === 0 ? 0 : 2,
    }).format(safeAmount);
  } catch {
    return `${currency} ${safeAmount.toFixed(2)}`;
  }
}

/**
 * Computes estimated per-person fare split across confirmed riders.
 * Formula: perPersonFare = totalRideFare / confirmedRiderCount
 */
export function calculateFareSplit(totalRideFare, confirmedRiderCount, currency = 'INR') {
  const total = Math.max(0, Number(totalRideFare) || 0);
  const riders = Math.max(1, Math.floor(Number(confirmedRiderCount) || 1));
  const perPersonFare = Math.round((total / riders) * 100) / 100;

  const formattedTotal = formatCurrency(total, currency);
  const formattedPerPerson = formatCurrency(perPersonFare, currency);
  const fareExplanation = `Estimated split: ${formattedTotal} total ÷ ${riders} confirmed ${
    riders === 1 ? 'rider' : 'riders'
  } = ${formattedPerPerson}/person (estimate only, not a processed payment).`;

  return {
    totalFare: total,
    confirmedRiderCount: riders,
    perPersonFare,
    currency,
    formattedTotal,
    formattedPerPerson,
    fareExplanation,
    isEstimate: true,
  };
}
