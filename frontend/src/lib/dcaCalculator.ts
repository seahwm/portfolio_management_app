export interface DcaSimulationParams {
  monthlyContribution: number;
  annualRatePercent: number;
  years: number;
  initialCapital: number;
}

export interface DcaChartPoint {
  year: number;
  label: string;
  principal: number;
  returns: number;
  totalValue: number;
  profitRate: number;
}

export interface DcaYearlyItem {
  year: number;
  yearText: string;
  principal: number;
  returns: number;
  totalValue: number;
  profitRate: number;
}

export interface DcaSimulationResult {
  finalPrincipal: number;
  finalEndingValue: number;
  finalReturns: number;
  finalProfitRate: number;
  profitRatio: number;
  principalRatio: number;
  multiplier: number;
  chartPoints: DcaChartPoint[];
  yearlyBreakdown: DcaYearlyItem[];
}

export interface DcaPreset {
  id: string;
  label: string;
  params: DcaSimulationParams;
}

export const DEFAULT_DCA_PARAMS: DcaSimulationParams = {
  monthlyContribution: 1000,
  annualRatePercent: 8.0,
  years: 10,
  initialCapital: 0,
};

export const DCA_PRESETS: DcaPreset[] = [
  {
    id: "conservative",
    label: "稳健理财 (4%)",
    params: {
      monthlyContribution: 500,
      annualRatePercent: 4.0,
      years: 10,
      initialCapital: 0,
    },
  },
  {
    id: "balanced",
    label: "指数定投 (8%)",
    params: {
      monthlyContribution: 1000,
      annualRatePercent: 8.0,
      years: 15,
      initialCapital: 5000,
    },
  },
  {
    id: "aggressive",
    label: "积极成长 (12%)",
    params: {
      monthlyContribution: 2000,
      annualRatePercent: 12.0,
      years: 20,
      initialCapital: 10000,
    },
  },
];

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

/**
 * Beginning-of-month compounding DCA simulation matching the original WinUI 3 formula:
 * Each month: deposit monthlyContribution first, then compound by (annualRatePercent / 100 / 12).
 */
export function calculateDcaSimulation(
  params: DcaSimulationParams
): DcaSimulationResult {
  const monthlyContribution = Math.max(0, Number(params.monthlyContribution) || 0);
  const annualRatePercent = Math.min(
    100,
    Math.max(0, Number(params.annualRatePercent) || 0)
  );
  const years = Math.min(60, Math.max(1, Math.round(Number(params.years) || 1)));
  const initialCapital = Math.max(0, Number(params.initialCapital) || 0);

  const monthlyRate = annualRatePercent / 100 / 12;

  let currentCapital = initialCapital;
  let currentPortfolioValue = initialCapital;

  const chartPoints: DcaChartPoint[] = [
    {
      year: 0,
      label: "起始",
      principal: round2(currentCapital),
      returns: 0,
      totalValue: round2(currentPortfolioValue),
      profitRate: 0,
    },
  ];

  const yearlyBreakdown: DcaYearlyItem[] = [];

  for (let y = 1; y <= years; y++) {
    for (let m = 1; m <= 12; m++) {
      currentCapital += monthlyContribution;
      currentPortfolioValue =
        (currentPortfolioValue + monthlyContribution) * (1 + monthlyRate);
    }

    const yearProfit = currentPortfolioValue - currentCapital;
    const yearProfitRate =
      currentCapital > 0 ? (yearProfit / currentCapital) * 100 : 0;

    chartPoints.push({
      year: y,
      label: `第 ${y} 年`,
      principal: round2(currentCapital),
      returns: round2(Math.max(0, yearProfit)),
      totalValue: round2(currentPortfolioValue),
      profitRate: yearProfitRate,
    });

    yearlyBreakdown.push({
      year: y,
      yearText: `第 ${y} 年`,
      principal: currentCapital,
      returns: yearProfit,
      totalValue: currentPortfolioValue,
      profitRate: yearProfitRate,
    });
  }

  const finalPrincipal = currentCapital;
  const finalEndingValue = currentPortfolioValue;
  const finalReturns = finalEndingValue - finalPrincipal;
  const finalProfitRate =
    finalPrincipal > 0 ? (finalReturns / finalPrincipal) * 100 : 0;
  const profitRatio =
    finalEndingValue > 0 ? finalReturns / finalEndingValue : 0;
  const principalRatio =
    finalEndingValue > 0 ? finalPrincipal / finalEndingValue : 0;
  const multiplier =
    finalPrincipal > 0 ? finalEndingValue / finalPrincipal : 1;

  return {
    finalPrincipal,
    finalEndingValue,
    finalReturns,
    finalProfitRate,
    profitRatio,
    principalRatio,
    multiplier,
    chartPoints,
    yearlyBreakdown,
  };
}
