import { describe, expect, it } from 'vitest';
import {
  computeLoanScore,
  getRecommendedLenders,
  scoreFormalRegistration,
  scoreRevenueStability,
} from './loan';

describe('scoreRevenueStability', () => {
  it('returns 0 when fewer than 3 months of data', () => {
    expect(scoreRevenueStability([100_000, 100_000])).toBe(0);
  });

  it('rewards perfectly flat revenue with 100', () => {
    expect(scoreRevenueStability([100_000, 100_000, 100_000, 100_000])).toBe(100);
  });

  it('penalises high variance', () => {
    const swingy = scoreRevenueStability([10_000, 200_000, 5_000, 180_000, 8_000, 220_000]);
    const stable = scoreRevenueStability([100_000, 102_000, 98_000, 101_000, 100_500, 99_000]);
    expect(swingy).toBeLessThan(40);
    expect(stable).toBeGreaterThan(80);
  });
});

describe('scoreFormalRegistration', () => {
  it('full credit only when both RDB and TIN are present', () => {
    expect(scoreFormalRegistration(true, true)).toBe(100);
    expect(scoreFormalRegistration(true, false)).toBe(60);
    expect(scoreFormalRegistration(false, true)).toBe(60);
    expect(scoreFormalRegistration(false, false)).toBe(0);
  });
});

describe('getRecommendedLenders', () => {
  it('top tier requires score ≥70 *and* RDB registered', () => {
    expect(getRecommendedLenders(85, true)).toContain('Bank of Kigali');
    expect(getRecommendedLenders(85, false)).not.toContain('Bank of Kigali');
  });
  it('mid tier ≥55 lists BPR + UNGUKA + Umwalimu', () => {
    expect(getRecommendedLenders(60, false)).toEqual(['BPR', 'UNGUKA Bank', 'Umwalimu SACCO']);
  });
  it('low tier ≥40 lists local SACCOs', () => {
    expect(getRecommendedLenders(45, false)).toEqual(['Local SACCO', 'Umurenge SACCO']);
  });
  it('below 40 advises building the profile', () => {
    const r = getRecommendedLenders(20, false);
    expect(r[0]).toMatch(/build your profile/i);
  });
});

describe('computeLoanScore — five contrasting profiles', () => {
  it('Profile A: strong applicant lands in top tier', () => {
    const r = computeLoanScore({
      monthlyRevenues: Array(12).fill(500_000),
      monthlyProfits: Array(12).fill(150_000),
      monthsOfData: 12,
      rdbRegistered: true,
      tinRegistered: true,
      hasOverdueTaxes: false,
    });
    expect(r.score).toBeGreaterThanOrEqual(85);
    expect(r.recommendedLenders).toContain('Bank of Kigali');
  });

  it('Profile B: solid history but no RDB → recommended lenders fall back to mid tier', () => {
    const r = computeLoanScore({
      monthlyRevenues: Array(8).fill(300_000),
      monthlyProfits: Array(8).fill(40_000), // ~13% margin
      monthsOfData: 8,
      rdbRegistered: false,
      tinRegistered: true,
      hasOverdueTaxes: false,
    });
    // Even with a strong overall score, missing RDB blocks the top tier.
    expect(r.recommendedLenders).not.toContain('Bank of Kigali');
    expect(r.gaps.find((g) => g.key === 'RDB_NOT_REGISTERED')).toBeDefined();
  });

  it('Profile C: short history + no TIN → low tier', () => {
    const r = computeLoanScore({
      monthlyRevenues: [200_000, 250_000, 180_000],
      monthlyProfits: [10_000, 15_000, 5_000],
      monthsOfData: 3,
      rdbRegistered: false,
      tinRegistered: false,
      hasOverdueTaxes: false,
    });
    expect(r.score).toBeLessThan(55);
    expect(r.gaps.map((g) => g.key)).toEqual(
      expect.arrayContaining(['DATA_HISTORY', 'TIN_NOT_REGISTERED', 'RDB_NOT_REGISTERED']),
    );
  });

  it('Profile D: loss-making business → profitability gap is highest impact', () => {
    const r = computeLoanScore({
      monthlyRevenues: Array(6).fill(100_000),
      monthlyProfits: Array(6).fill(-10_000),
      monthsOfData: 6,
      rdbRegistered: true,
      tinRegistered: true,
      hasOverdueTaxes: false,
    });
    expect(r.breakdown.profitability).toBe(0);
    expect(r.gaps[0]?.key).toBe('PROFITABILITY');
  });

  it('Profile E: overdue taxes zero out compliance + show as a gap', () => {
    const r = computeLoanScore({
      monthlyRevenues: Array(12).fill(400_000),
      monthlyProfits: Array(12).fill(80_000),
      monthsOfData: 12,
      rdbRegistered: true,
      tinRegistered: true,
      hasOverdueTaxes: true,
    });
    expect(r.breakdown.taxCompliance).toBe(0);
    expect(r.gaps.find((g) => g.key === 'TAXES_OVERDUE')).toBeDefined();
  });
});
